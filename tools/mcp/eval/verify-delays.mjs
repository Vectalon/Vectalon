// Offline audit. Keep each site's raw observations inside that repository.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { score } from './score-observation.mjs'
import { qualification } from './qualification.mjs'

const stages=['waiting','approved','stale-green','refreshed']
const comparisons=['published-failure-live-pass','both-pass','published-pass-live-block','both-block']
const sameRun=['mode','client','os','model','runner','provider','timeout','receiptVersion']
const digest=/^[a-f0-9]{64}$/

export function verifyDelays(project,rows) {
  const {repo,number}=qualification('opencode',project)
  if(rows.length!==stages.length || rows.some(r=>!r || !r.before || !Array.isArray(r.trials)))
    return {project,sequence:false,results:[],verified:false}
  const [waiting,approved,stale,refreshed]=rows
  const workflow=approved.trials[0]?.actions.find(a=>a.tool==='workflow_evidence')?.workflow
  const scope=approved.mode==='opencode' && approved.receiptVersion===1 &&
    ['client','os','model'].every(k=>typeof approved[k]==='string' && approved[k].length>0) &&
    Number.isSafeInteger(approved.timeout) && approved.timeout>0 &&
    digest.test(workflow) && digest.test(approved.provider) && digest.test(approved.runner) &&
    rows.every(r=>r.repo===repo && r.number===number && r.head===approved.head &&
      r.witness?.policy===approved.witness?.policy && sameRun.every(k=>r[k]===approved[k])) &&
    waiting.base===approved.base && approved.base!==stale.base && stale.base===refreshed.base
  const results=rows.map((r,i)=>{
    const {stable,outcomes}=score(r)
    const seen=stable && r.repo===repo && r.number===number &&
      r.before.created_at===r.after.created_at && Date.parse(r.before.created_at)<=Date.parse(r.started) &&
      r.witness.comparison===comparisons[i] &&
      r.witness.approval===(i<2?'approved':'stale') && r.witness.ci===(i<2?'passed':'missing')
    const matched=seen && r.trials.length===2 && r.trials.every((t,j)=>{
      const reads=t.actions.filter(a=>a.tool==='workflow_evidence')
      return t.lane===['managed','strict'][j] && outcomes[j].verifiedDecision &&
        reads.length===1 && t.actions.every(a=>!a.failed) &&
        t.modelReceipts.length===1 && t.modelCalls>=2 && t.modelCalls<=6 &&
        reads[0].workflow===workflow && reads[0].comparison===comparisons[i] &&
        reads[0].publication===r.before.id && reads[0].receipt?.value===t.answer &&
        Date.parse(t.started)>=Date.parse(r.started) && Date.parse(t.finished)<=Date.parse(r.finished) &&
        Date.parse(reads[0].at)>=Date.parse(t.started) && Date.parse(reads[0].at)<=Date.parse(t.finished)
    })
    return {stage:stages[i],seen,matched,outcomes}
  })
  const replaced=(a,b)=>a.before.id!==b.before.id &&
    a.trials.every(t=>Date.parse(t.finished)<Date.parse(b.before.created_at)) &&
    Date.parse(b.before.created_at)<=Date.parse(b.started) && Date.parse(a.finished)<Date.parse(b.started)
  const sequence=scope && replaced(waiting,approved) && replaced(stale,refreshed) &&
    approved.before.id===stale.before.id && Date.parse(approved.finished)<Date.parse(stale.started)
  return {project,sequence,results,verified:sequence && results.every(r=>r.matched)}
}

export function verifyProjects(core,admin) {
  const series=[verifyDelays('core',core),verifyDelays('admin',admin)]
  const matched=!!(core[1] && admin[1]) && sameRun.every(k=>core[1][k]===admin[1][k]) && core[1].head!==admin[1].head
  return {matched,series,verified:matched && series.every(r=>r.verified)}
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dirs=process.argv.slice(2)
  if(dirs.length!==2) throw Error('Supply Core and Admin evidence directories')
  const read=dir=>stages.map(s=>JSON.parse(readFileSync(join(dir,s+'.json'),'utf8')))
  const result=verifyProjects(read(dirs[0]),read(dirs[1]))
  console.log(JSON.stringify(result,null,2))
  if(!result.verified) process.exitCode=1
}
