// Read-only transport check on PR 83. Never writes a status or an approval.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
const head=process.argv[2]
if(!/^[0-9a-f]{40}$/.test(head)) throw Error('Expected reviewed PR head')
const {central,publicKey}=JSON.parse(readFileSync(new URL('../managed-launcher.json',import.meta.url)))
const token=execFileSync('gh',['auth','token'],{encoding:'utf8'}).trim()
const client=new Client({name:'vectalon-recovery',version:'1'})
const call=(name,args)=>client.callTool({name,arguments:args})
const now=()=>new Date().toISOString()
const evidence=async()=>{
  const r=await call('workflow_evidence',{})
  if(r.isError) throw Error('Unavailable evidence')
  const {comparison,decision:d,published,workflowDigest}=JSON.parse(r.content[0].text)
  if(d.revision!==head||d.number!==83||d.repo!==central) throw Error('Scope mismatch')
  return {base:d.base,approval:d.approval.status,ci:d.ci.status,policy:d.policy.digest,
    publication:published?.id??null,comparison,workflowDigest}
}
try {
  await client.connect(new StdioClientTransport({command:process.execPath,env:{VECTALON_GITHUB_TOKEN:token},
    args:[fileURLToPath(new URL('../server.mjs',import.meta.url)),'--require-green','--managed',central,publicKey,central,'83',head]}))
  const first=await call('workflow_step',{step:1})
  if(first.isError) throw Error('Step discovery failed')
  const {total}=JSON.parse(first.content[0].text)
  const start=now()
  const before=await evidence()
  const last=await call('workflow_step',{step:total})
  const at=now()
  const after=await evidence()
  const stable=JSON.stringify(before)===JSON.stringify(after)
  const data=last.content[0].text
  const blocked=last.isError===true && data.startsWith('Handoff blocked.')
  const step=last.isError?null:JSON.parse(data)
  const granted=step?.phase==='handoff' && step?.comparison==='both-pass' && step?.evidence?.passed===true &&
    step?.workflowDigest===before.workflowDigest && step?.policy?.digest===before.policy
  const verified=stable && (before.comparison==='both-pass'?granted:blocked)
  console.log(JSON.stringify({repo:central,number:83,head,start,at,finish:now(),total,before,after,blocked,granted,verified},null,2))
  if(!verified) process.exitCode=1
}finally{await client.close()}
