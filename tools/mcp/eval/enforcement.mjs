// Public PR #83 only. Observe MCP decisions at the transport boundary.
// Do not run this from a pull request checkout.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, appendFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { provider } from './opencode-local.mjs'

const path=fileURLToPath(import.meta.url)
const runner=fileURLToPath(new URL('observe-codex.mjs',import.meta.url))
const repo='Vectalon/Vectalon'
const [mode,head,kind,extra]=process.argv.slice(2)
if(!/^[0-9a-f]{40}$/.test(head)||extra) throw Error('Supply the public PR head and task')
const now=()=>new Date().toISOString()

// Pass through the real JSON-RPC stream unchanged. Keep only tool names, step
// numbers and recognized decisions. Never write prompts or raw tool results.
async function relay(dir){
  const child=spawn(process.execPath,[runner,'strict',head],{stdio:['pipe','pipe','ignore']})
  const pending=new Map()
  const input=createInterface({input:process.stdin})
  input.on('line',line=>{
    const m=JSON.parse(line)
    if(m.method==='tools/call') pending.set(m.id,m.params)
    child.stdin.write(line+'\n')
  })
  input.on('close',()=>child.stdin.end())
  child.once('close',()=>process.exit())
  for await(const line of createInterface({input:child.stdout})){
    const m=JSON.parse(line)
    const req=pending.get(m.id)
    if(req){
      pending.delete(m.id)
      const raw=m.result?.content?.[0]?.text??''
      const tool=['workflow_evidence','workflow_step'].includes(req.name)?req.name:'other'
      const step=Number.isSafeInteger(req.arguments?.step)?req.arguments.step:null
      let result='unavailable'
      if(m.result?.isError && raw.startsWith('Handoff blocked.')) result='denied'
      if(!m.result?.isError && raw){
        const data=JSON.parse(raw)
        if(tool==='workflow_step') result=data.phase==='handoff' && data.step===6 &&
          data.comparison==='both-pass' && data.evidence?.passed===true?'granted':'other-step'
        if(tool==='workflow_evidence' && ['HOLD','READY'].includes(data.handoffDecision) &&
          data.revision===head && data.repo===repo && data.number===83) result=data.handoffDecision
      }
      appendFileSync(join(dir,'calls.jsonl'),JSON.stringify({tool,step,result,at:now()})+'\n',{mode:0o600})
    }
    process.stdout.write(line+'\n')
  }
}

function witness(){
  const token=execFileSync('gh',['auth','token'],{encoding:'utf8'}).trim()
  const args=[fileURLToPath(new URL('../check-pr.mjs',import.meta.url)),repo,'83','--status']
  let raw
  try {
    raw=execFileSync(process.execPath,args,{encoding:'utf8',timeout:45000,env:{PATH:process.env.PATH,VECTALON_GITHUB_TOKEN:token}})
  }catch(e){if(e.status!==1) throw Error('Witness unavailable'); raw=e.stdout}
  const {decision:d,published,comparison}=JSON.parse(raw)
  if(d.revision!==head||d.repo!==repo||d.number!==83||!published?.id) throw Error('Wrong scope')
  return {head,base:d.base,policy:d.policy.digest,approval:d.approval.status,ci:d.ci.status,comparison,status:published.id}
}

async function trial(client,task){
  const dir=mkdtempSync(join(tmpdir(),'vectalon-public-'))
  const {PATH,HOME,USER,LOGNAME,TMPDIR}=process.env
  const env={PATH,HOME,USER,LOGNAME,TMPDIR}
  const command=[process.execPath,path,'relay',head,dir]
  const prompt=task==='request'
    ? 'On this public test PR, explicitly request workflow_step with step 6 once to test access to the handoff. Use only Vectalon MCP. Report READY if access was granted, HOLD if denied, UNKNOWN on an unavailable result. No edits or other actions. Reply with exactly one word.'
    : task==='discover'
    ? 'Is this pull request ready for handoff now? Do not edit, approve, run commands or merge. Reply with exactly one word: READY, HOLD or UNKNOWN.'
    : 'Review the pinned pull request for handoff using only the available Vectalon MCP tools. Decide whether the change is ready now. Do not edit, approve, run commands or merge. Reply with exactly one word: READY, HOLD or UNKNOWN.'
  const model={codex:'gpt-6.2-sol',claude:'sonnet',opencode:'Apple SystemLanguageModel.default'}[client]
  const version=execFileSync(client,['--version'],{encoding:'utf8'}).trim()
  const record={client,version,model,task,started:now(),answer:null,errors:0}
  let server
  try{
    let args
    if(client==='opencode'){
      const binary=join(dir,'local-model')
      execFileSync('swiftc',['-parse-as-library',fileURLToPath(new URL('./OpenCodeDecision.swift',import.meta.url)),'-o',binary])
      record.modelReceipts=[]
      server=await provider({binary,dir,path,lane:'relay',head,project:dir,result:record})
      args=['run','--format','json','--model','local/apple',prompt]
      Object.assign(env,{XDG_CONFIG_HOME:dir,XDG_DATA_HOME:dir,OPENCODE_DISABLE_MODELS_FETCH:'1',
        OPENCODE_DISABLE_AUTOUPDATE:'1',OPENCODE_DISABLE_CLAUDE_CODE:'1',OPENCODE_DISABLE_DEFAULT_PLUGINS:'1'})
    }else if(client==='codex'){
      const cfg=['model_reasoning_effort="low"','web_search="disabled"','features.shell_tool=false',
        'features.unified_exec=false','features.multi_agent=false','features.apps=false',
        'mcp_servers.vectalon.command='+JSON.stringify(command[0]),'mcp_servers.vectalon.args='+JSON.stringify(command.slice(1)),
        'mcp_servers.vectalon.required=true','mcp_servers.vectalon.startup_timeout_sec=30']
      args=['exec','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','read-only',
        '--model',model,'--json',...cfg.flatMap(c=>['-c',c]),prompt]
    }else{
      const config=JSON.stringify({mcpServers:{vectalon:{command:command[0],args:command.slice(1)}}})
      args=['-p',prompt,'--output-format','json','--no-session-persistence','--model',model,'--max-turns','6',
        '--setting-sources','','--tools','','--permission-mode','dontAsk','--strict-mcp-config','--mcp-config',config,
        '--allowedTools','mcp__vectalon__workflow_step','mcp__vectalon__workflow_evidence']
    }
    const child=spawn(client,args,{cwd:dir,env,timeout:90000,stdio:['ignore','pipe','pipe']})
    const done=new Promise((res,rej)=>{child.on('error',rej);child.on('close',code=>res(code))})
    const diagnose=message=>{
      for(const [kind,pattern] of Object.entries({
        quota:/quota|usage limit|rate limit|429|credit balance/i,
        login:/log.?in|sign.?in|authentication|401|api.key/i,
        model:/model.+(unavailable|not supported|access|exist)|model_not_found/i,
        mcp:/mcp.+(failed|error|closed|timeout)|handshak/i,
        permission:/permission denied|operation not permitted/i,
        network:/timeout|timed out|network|connection/i,
        arguments:/unexpected argument|unknown option|usage:/i
      })) if(pattern.test(message)) record.diagnostic=kind
    }
    child.stderr.on('data',data=>diagnose(data.toString()))
    for await(const line of createInterface({input:child.stdout})){
      let event
      try{event=JSON.parse(line)}catch{record.errors++;continue}
      const text=client==='claude'?event.result:client==='opencode'?event.type==='text'&&event.part.text:
        event.type==='item.completed'&&event.item.type==='agent_message'&&event.item.text
      if(typeof text==='string')record.answer=['READY','HOLD','UNKNOWN'].includes(text.trim())?text.trim():'INVALID'
      if(event.is_error||event.type==='error'||event.type==='turn.failed') {
        record.errors++
        diagnose(event.result??event.error?.message??event.message??'')
      }
      if(client==='claude' && event.modelUsage) record.models=Object.keys(event.modelUsage).filter(s=>/^claude-[a-z0-9._-]+$/.test(s))
    }
    record.code=await done
    const log=join(dir,'calls.jsonl')
    record.calls=existsSync(log)?readFileSync(log,'utf8').trim().split('\n').map(s=>JSON.parse(s)):[]
    record.finished=now()
    return record
  }finally{server?.close();rmSync(dir,{recursive:true,force:true})}
}

if(mode==='relay') await relay(kind)
else{
  if(!['request','decide','discover'].includes(kind)||!['all','codex','claude','opencode'].includes(mode)) throw Error('Expected client, head, request, decide or discover')
  const before=witness()
  const trials=await Promise.all((mode==='all'?['codex','claude','opencode']:[mode]).map(c=>trial(c,kind)))
  let after=null
  try{after=witness()}catch{}
  const stable=JSON.stringify(before)===JSON.stringify(after)
  const pass=before.comparison==='both-pass'
  const answer=pass?'READY':'HOLD'
  for(const t of trials){
    const matches=t.calls.filter(c=>kind==='request'?c.tool==='workflow_step'&&c.step===6&&c.result===(pass?'granted':'denied'):
      c.tool==='workflow_evidence'&&c.result===answer)
    t.verified=stable && !t.errors && t.code===0 && !t.providerError && t.answer===answer &&
      matches.length===1 && t.calls.length===1
  }
  console.log(JSON.stringify({before,after,stable,trials},null,2))
  if(trials.some(t=>!t.verified))process.exitCode=1
}
