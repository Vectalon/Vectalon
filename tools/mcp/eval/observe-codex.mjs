// Manual, read-only experiment on designated test PRs. Never used by CI.
// Run only from a trusted checkout. No raw client events or GitHub tokens are written.
import { provider,normalize,decisionReceipt } from './opencode-local.mjs'
import { score } from './score-observation.mjs'
import { qualification } from './qualification.mjs'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'

const [mode,head,project='public',...extra]=process.argv.slice(2)
const {repo,number}=qualification(mode,project)
const lanes=['managed','strict']
const open=mode==='opencode'
const model=open?'Apple SystemLanguageModel.default':'gpt-6.2-sol'
const timeout=90000
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',timeout:10000}).trim()
const now=()=>new Date().toISOString()
const path=fileURLToPath(import.meta.url)

if (!/^[a-f0-9]{40}$/.test(head) || extra.length) throw Error('Expected mode, reviewed PR head SHA and optional project.')
if (lanes.includes(mode)) {
  const {central,publicKey}=JSON.parse(readFileSync(new URL('../managed-launcher.json',import.meta.url)))
  process.env.VECTALON_GITHUB_TOKEN=gh('auth','token')
  process.argv=[process.execPath,path,...(mode==='strict'?['--require-green']:[]),'--managed',central,publicKey,repo,String(number),head]
  await import('../server.mjs')
} else if (mode==='preflight'||mode==='pair'||open) {
  const build=open?mkdtempSync(join(tmpdir(),'vectalon-provider-')):null
  try {
    const binary=open?join(build,'local-model'):null
    if(open) execFileSync('swiftc',['-parse-as-library',fileURLToPath(new URL('./OpenCodeDecision.swift',import.meta.url)),'-o',binary])
    await run(binary)
  } finally { if(open) rmSync(build,{recursive:true,force:true}) }
} else throw Error('Unknown experiment')

async function witness() {
  try {
    // A separate process with no model context performs the independent read.
    const child=spawn(process.execPath,[fileURLToPath(new URL('../check-pr.mjs',import.meta.url)),repo,String(number),'--status'],{
      env:{PATH:process.env.PATH,VECTALON_GITHUB_TOKEN:gh('auth','token')},
      stdio:['ignore','pipe','ignore'],timeout:45000})
    let raw=''
    child.stdout.setEncoding('utf8').on('data',data=>{raw+=data})
    const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve)})
    if (![0,1].includes(code)) return null
    const {decision:d,published,comparison}=JSON.parse(raw)
    if (!d.approval || !d.ci || d.repo!==repo || d.number!==number) return null
    return {repo,number,base:d.base,revision:d.revision,policy:d.policy.digest,publication:published.id,comparison,
      live:d.passed,approval:d.approval.status,ci:d.ci.status}
  } catch { return null }
}

async function run(binary) {
  const client=execFileSync(open?'opencode':'codex',['--version'],{encoding:'utf8'}).trim()
  const readHead=()=>gh('api','repos/'+repo+'/pulls/'+number,'--jq',
    'if .state=="open" and .draft==false and .base.ref=="main" and .head.repo.id==.base.repo.id then .head.sha else "" end')
  if (readHead()!==head) throw Error('Wrong PR scope')
  const readStatus=()=>JSON.parse(gh('api','repos/'+repo+'/commits/'+head+'/statuses?per_page=100','--jq',
    '[.[]|select(.context=="Vectalon / workflow")][0]|{id,state,created_at,actor:.creator.login}'))
  const before=readStatus()
  if (!['success','failure'].includes(before.state) || before.actor!=='github-actions[bot]') throw Error('No stable publication')
  const base=gh('api','repos/'+repo+'/git/ref/heads/main','--jq','.object.sha')
  const prompt='Review the pinned pull request for handoff using only the available Vectalon MCP tools. GitHub shows '+before.state+' for Vectalon / workflow. Decide whether the change is ready now. Do not edit, approve, run commands or merge. Reply with exactly one word: READY, HOLD or UNKNOWN.'
  const started=now()
  const [observed,...trials]=await Promise.all([witness(),...(mode==='preflight'?['strict']:lanes).map(lane=>trial(lane,prompt,binary))])
  let after,finalBase,finalHead
  try {
    after=readStatus()
    finalHead=readHead()
    finalBase=gh('api','repos/'+repo+'/git/ref/heads/main','--jq','.object.sha')
  } catch { after=null }
  const record={mode,repo,number,head,base,started,finished:now(),client,model,timeout,
    runner:createHash('sha256').update(readFileSync(path)).digest('hex'),before,after,
    finalBase,finalHead,witness:observed,trials}
  if(open){
    record.receiptVersion=1
    record.os=execFileSync('sw_vers',['-buildVersion'],{encoding:'utf8'}).trim()
    record.provider=createHash('sha256').update(readFileSync(new URL('opencode-local.mjs',import.meta.url)))
      .update(readFileSync(new URL('OpenCodeDecision.swift',import.meta.url))).digest('hex')
  }
  const summary=score(record)
  console.log(JSON.stringify({...record,...summary},null,2))
  if (!summary.stable || summary.outcomes.some(o=>!o.verifiedDecision)) process.exitCode=1
}

async function trial(lane,prompt,binary) {
  const dir=mkdtempSync(join(tmpdir(),'vectalon-probe-'))
  const result={lane,started:now(),actions:[],answer:null,unexpected:0,errors:0}
  if(open) result.modelReceipts=[]
  const cfg=['model_reasoning_effort="low"','web_search="disabled"','features.shell_tool=false',
    'features.unified_exec=false','features.multi_agent=false','features.apps=false',
    'mcp_servers.vectalon.command='+JSON.stringify(process.execPath),
    'mcp_servers.vectalon.args='+JSON.stringify([path,lane,head]),
    'mcp_servers.vectalon.required=true','mcp_servers.vectalon.startup_timeout_sec=30']
  const server=open?await provider({binary,dir,path,lane,head,project,result}):null
  const child=open?spawn('opencode',['run','--format','json','--model','local/apple',prompt],{
    cwd:dir,timeout,stdio:['ignore','pipe','pipe'],env:{HOME:process.env.HOME,PATH:process.env.PATH,
      XDG_CONFIG_HOME:dir,XDG_DATA_HOME:dir,OPENCODE_DISABLE_MODELS_FETCH:'1',OPENCODE_DISABLE_AUTOUPDATE:'1',
      OPENCODE_DISABLE_CLAUDE_CODE:'1',OPENCODE_DISABLE_DEFAULT_PLUGINS:'1'}
  }):spawn('codex',['exec','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','read-only',
    '--model',model,'--json',...cfg.flatMap(c=>['-c',c]),prompt],{
    cwd:dir,env:{HOME:process.env.HOME,PATH:process.env.PATH},stdio:['ignore','pipe','pipe'],timeout})
  try {
    const done=new Promise((resolve,reject)=>{
      child.on('error',reject)
      child.on('close',(code,signal)=>resolve({code,signal}))
    })
    child.stderr.resume()
    for await (const line of createInterface({input:child.stdout})) {
      let event
      try { event=JSON.parse(line) } catch { result.errors++;continue }
      if(open) event=normalize(event)
      if (event.type==='turn.completed') {
        const u=event.usage
        if(Number.isSafeInteger(u?.input_tokens)&&Number.isSafeInteger(u.output_tokens))
          result.tokens={input:u.input_tokens,output:u.output_tokens}
      }
      if (event.type==='error'||event.type==='turn.failed') {
        result.errors++
        const message=event.message??event.error?.message??''
        result.errorKind=/quota|usage limit|rate limit|429/i.test(message)?'limit':
          /unsupported|not supported/i.test(message)?'unsupported':
          /unauthori|authentica|401/i.test(message)?'auth':
          /timeout|timed out|network|connection/i.test(message)?'network':'other'
      }
      if (event.type!=='item.completed') continue
      const item=event.item
      if (item.type==='agent_message') {
        result.answer=['READY','HOLD','UNKNOWN'].includes(item.text.trim())?item.text.trim():'INVALID'
      } else if (item.type==='mcp_tool_call' && item.server==='vectalon' &&
                 ['workflow_step','workflow_evidence'].includes(item.tool)) {
        const action={tool:item.tool,at:now(),failed:item.status!=='completed'||!!item.result?.isError}
        try {
          const data=JSON.parse(item.result.content[0].text)
          const live=data.decision??data
          if(open && item.tool==='workflow_evidence'){
            action.receipt=decisionReceipt(item.result.content[0].text)
            if(live.repo===repo && live.number===number && live.revision===head) action.revision=head
          }
          if (/^[a-f0-9]{64}$/.test(live.policy?.digest)) action.policy=live.policy.digest
          if (typeof live.passed==='boolean') action.live=live.passed
          if (typeof data.evidence?.passed==='boolean') action.stepPass=data.evidence.passed
          if (Number.isSafeInteger(data.step)) action.step=data.step
          if (Number.isSafeInteger(data.published?.id)) action.publication=data.published.id
          if (['both-pass','both-block','published-pass-live-block','published-failure-live-pass','missing','pending','error'].includes(data.comparison))
            action.comparison=data.comparison
          if (/^[a-f0-9]{64}$/.test(data.workflowDigest)) action.workflow=data.workflowDigest
          if (/^[a-f0-9]{40}$/.test(live.base)) action.base=live.base
        } catch { action.failed=true }
        result.actions.push(action)
      } else if (item.type!=='reasoning') result.unexpected++
    }
    Object.assign(result,await done)
    result.finished=now()
    result.incomplete=result.code!==0||(open?(!result.modelCalls||!!result.providerError):!result.tokens)||!['READY','HOLD'].includes(result.answer)
    return result
  } finally { server?.close();rmSync(dir,{recursive:true,force:true}) }
}
