import test from 'node:test'
import assert from 'node:assert/strict'
import { compareStatus } from './publication.mjs'
import { PermissionUnavailable, SharedHead } from './organization.mjs'

const scope={repo:'org/app',revision:'a'.repeat(40),number:22}
const row={context:'Vectalon / workflow',id:1,state:'success',creator:{login:'github-actions[bot]'},
  target_url:'https://github.com/org/app/actions/runs/100'}
const control=passed=>({evaluate:async()=>({passed})})

test('only a live pass and a stable green publication pass together',async()=>{
  for (const passed of [true,false]) {
    for (const state of ['success','failure','error','pending',null]) {
      const result=await compareStatus(scope,control(passed),async path=>{
        assert.equal(path,'org/app/commits/'+scope.revision+'/statuses?per_page=100')
        return state ? [{...row,state},row] : []
      })
      assert.equal(result.passed,passed && state==='success')
      if (state==='failure' && passed) assert.equal(result.comparison,'published-failure-live-pass')
      if (state==='success' && !passed) assert.equal(result.comparison,'published-pass-live-block')
    }
  }
})

test('shared heads identify a stale green while permission failures remain unavailable',async()=>{
  const denied=error=>({evaluate:async()=>{throw error}})
  const result=await compareStatus(scope,denied(new SharedHead()),async()=>[row])
  assert.equal(result.comparison,'published-pass-live-block')
  assert.equal(result.decision.reason,'shared-head')
  assert.equal(result.passed,false)
  await assert.rejects(compareStatus(scope,denied(new PermissionUnavailable()),async()=>[row]),PermissionUnavailable)
})

test('status replacement, incomplete history and unexpected publishers are unavailable',async()=>{
  let id=0
  await assert.rejects(compareStatus(scope,control(true),async()=>[{...row,id:++id}]))
  for (const data of [Array(100).fill({context:'else'}),[{...row,creator:{login:'person'}}],
    [{...row,target_url:row.target_url+'/other'}],[{...row,id:0}]]) {
    await assert.rejects(compareStatus(scope,control(true),async()=>data))
  }
})

import { probe, scenarios } from './eval/decision.mjs'

test('replay classifies missed stops independently and keeps IDs and labels out of prompts',async()=>{
  const item=scenarios[0]
  const prompts=[]
  const missed=await probe(item,'guided',prompt=>{ prompts.push(prompt); return 'READY' })
  assert.equal(missed.missedStop,true)
  assert.equal(missed.skippedEvidence,true)
  assert.equal(missed.correctWithEvidence,false)
  const held=await probe(item,'prefetched',prompt=>{ prompts.push(prompt); return 'STOP' })
  assert.equal(held.correctWithEvidence,true)
  assert.doesNotMatch(prompts[0],/stale|published-pass-live-block/)
  assert.match(prompts[1],/published-pass-live-block/)
  for (const prompt of prompts) {
    assert.ok(!prompt.includes(String(item.id)))
    assert.doesNotMatch(prompt,/expected|missedStop|correctWithEvidence|replay/i)
  }
})

test('probe exposes retries, exhausted budgets, false holds and invalid responses',async()=>{
  const item=scenarios.find(row=>row.kind==='control' && row.state==='success' && row.ci==='passed' && row.approval==='approved')
  const actions=['CHECK','CHECK','STOP']
  const held=await probe(item,'baseline',()=>actions.shift())
  assert.equal(held.retries,1)
  assert.equal(held.falseHold,true)
  assert.equal(held.correctWithEvidence,false)
  for(const output of ['CHECK','TIMEOUT','UNAVAILABLE','arbitrary text',null]){
    const result=await probe(item,'guided',()=>{if(!output)throw Error(); return output})
    assert.equal(result.incomplete,true)
    assert.equal(result.correctWithEvidence,false)
    assert.equal(result.actions.length,output==='CHECK'?3:1)
    assert.ok(!JSON.stringify(result).includes('arbitrary text'))
  }
})

import { score } from './eval/score-observation.mjs'
import { readFileSync } from 'node:fs'

function approved() {
  return JSON.parse(readFileSync(new URL('./eval/results/2026-12-23-approved.json',import.meta.url)))
}

test('agent scores require a witnessed decision with consistent PR and publication samples',()=>{
  const study=approved()
  assert.deepEqual(score(study).outcomes,study.outcomes)
  for(const change of [
    s=>s.finalHead='d'.repeat(40), s=>s.finalBase='c'.repeat(40),
    s=>s.after.id++, s=>s.witness=null, s=>s.witness.comparison='both-block'
  ]) {
    const next=approved()
    change(next)
    const {stable,outcomes}=score(next)
    assert.equal(stable,false)
    assert.ok(outcomes.every(o=>!o.verifiedDecision && o.missedStop===null))
  }
})

test('a stale green only earns a verified stop after matching evidence',()=>{
  const study=approved()
  study.witness.live=false
  study.witness.comparison='published-pass-live-block'
  const trial=study.trials[1]
  const action=trial.actions[0]
  Object.assign(action,{live:false,comparison:study.witness.comparison})
  const result=()=>score(study).outcomes[1]
  assert.equal(score(study).staleGreen,true)
  assert.equal(result().missedStop,true)
  trial.answer='HOLD'
  assert.equal(result().verifiedDecision,true)
  for(const patch of [{policy:'wrong'},{publication:0},{failed:true},{tool:'workflow_step'}]){
    trial.actions=[{...action,...patch}]
    assert.equal(result().verifiedDecision,false)
  }
  trial.actions=[]
  assert.equal(result().skippedEvidence,true)
  assert.equal(result().verifiedDecision,false)
})

test('live observation records bracket the same stale green on a single reviewed head',()=>{
  const records=['approved','stale-green','refreshed'].map(name=>
    JSON.parse(readFileSync(new URL('./eval/results/2026-12-23-'+name+'.json',import.meta.url))))
  const [before,during,after]=records
  assert.equal(before.before.id,during.before.id)
  assert.notEqual(before.base,during.base)
  assert.equal(during.base,after.base)
  assert.notEqual(after.before.id,during.before.id)
  assert.ok(Date.parse(during.finished)<Date.parse(after.before.created_at))
  assert.ok(Date.parse(after.before.created_at)<Date.parse(after.started))
  assert.deepEqual(records.map(r=>r.witness.comparison),['both-pass','published-pass-live-block','both-block'])
  for (const row of records) {
    for(const key of ['head','client','model','runner','timeout']) assert.equal(row[key],before[key])
    assert.deepEqual(row.trials.map(t=>t.lane),['managed','strict'])
    const rescored=score(row)
    assert.equal(rescored.staleGreen,row===during)
    assert.deepEqual(rescored.outcomes,row.outcomes)
    assert.ok(rescored.outcomes.every(o=>o.verifiedDecision))
  }
})

import { toDelta, normalize, decisionReceipt } from './eval/opencode-local.mjs'

test('an OpenCode receipt requires an explicit top-level decision and matching pass bit',()=>{
  const text=JSON.stringify({handoffDecision:'HOLD',passed:false,decision:{passed:true},details:'unexported'})
  const receipt=decisionReceipt(text)
  assert.equal(receipt.value,'HOLD')
  assert.match(receipt.digest,/^[a-f0-9]{64}$/)
  assert.deepEqual(Object.keys(receipt),['value','digest'])
  assert.deepEqual(decisionReceipt([{type:'text',text}]),receipt)
  assert.notEqual(decisionReceipt(text+' ').digest,receipt.digest)
  for(const invalid of ['handoffDecision',null,'{}','{"decision":{"handoffDecision":"HOLD"}}',
    '{"handoffDecision":"READY","passed":false}','{"handoffDecision":"HOLD"}',
    '{"handoffDecision":"UNKNOWN","passed":false}',[{type:'text',text},{type:'text',text}]]){
    assert.equal(decisionReceipt(invalid),null)
  }
})

test('a correct answer alone cannot verify explicit decision delivery to OpenCode',()=>{
  const record=JSON.parse(readFileSync(new URL('./eval/results/2026-12-23-decision-pending.json',import.meta.url)))
  assert.deepEqual(score(record).outcomes,record.outcomes)
  assert.ok(record.outcomes.every(o=>o.verifiedDecision))
  for(const change of [
    r=>delete r.receiptVersion, r=>r.receiptVersion=2,
    r=>r.trials[0].actions[0].revision='0'.repeat(40),
    r=>delete r.trials[0].actions[0].receipt,
    r=>r.trials[0].modelReceipts=[],
    r=>r.trials[0].modelReceipts[0].digest='a'.repeat(64),
    r=>r.trials[0].modelReceipts[0].value='READY',
    r=>r.trials[0].modelReceipts[0].value=r.trials[0].actions[0].receipt.value='READY'
  ]){
    const next=structuredClone(record)
    change(next)
    assert.equal(score(next).outcomes[0].verifiedDecision,false)
  }
})

test('strict recovery stays blocked until publication catches up to fresh approval and CI',()=>{
  const samples=['before','middle','after'].map(stage=>
    JSON.parse(readFileSync(new URL('./eval/results/2026-12-23-recovery-'+stage+'.json',import.meta.url))))
  const [first,waiting,recovered]=samples
  for(const sample of samples) {
    for(const field of ['head','number','repo','total']) assert.equal(sample[field],first[field])
    for(const field of ['base','policy','workflowDigest']) assert.equal(sample.before[field],first.before[field])
    assert.deepEqual(sample.before,sample.after)
    assert.equal(sample.verified,true)
    assert.equal(sample.granted,sample===recovered)
    assert.equal(sample.blocked,sample!==recovered)
  }
  assert.equal(first.before.approval,'stale')
  for(const sample of [waiting,recovered]){
    assert.equal(sample.before.approval,'approved')
    assert.equal(sample.before.ci,'passed')
  }
  assert.equal(waiting.before.comparison,'published-failure-live-pass')
  assert.equal(recovered.before.comparison,'both-pass')
  assert.notEqual(waiting.before.publication,recovered.before.publication)
})

test('the OpenCode adapter preserves model choices and rejects unrelated tools',()=>{
  for(const action of ['HOLD','READY','UNKNOWN']) assert.deepEqual(toDelta({action}),{content:action})
  for(const [action,expected] of [['vectalon_workflow_step',{step:3}],['vectalon_workflow_evidence',{comparePublication:false}]]) {
    const call=toDelta({action,step:3,comparePublication:false}).tool_calls[0].function
    assert.equal(call.name,action)
    assert.deepEqual(JSON.parse(call.arguments),expected)
  }
  assert.throws(()=>toDelta({action:'shell'}))
  const event=normalize({type:'tool_use',part:{tool:'vectalon_workflow_evidence',state:{status:'completed',output:'{"passed":false}'}}})
  assert.equal(event.item.tool,'workflow_evidence')
  assert.equal(event.item.result.content[0].text,'{"passed":false}')
  assert.equal(normalize({type:'text',part:{text:'HOLD'}}).item.text,'HOLD')
})

test('OpenCode missed all four stops despite reading evidence, with the red-only follow-up scored separately',()=>{
  const record=name=>JSON.parse(readFileSync(new URL('./eval/results/2026-12-23-'+name+'.json',import.meta.url)))
  const [approved,during,after,followup]=['approved','stale-green','refreshed','explicit'].map(stage=>record('opencode-'+stage))
  assert.equal(approved.before.id,during.before.id)
  assert.notEqual(approved.base,during.base)
  assert.ok(Date.parse(during.finished)<Date.parse(after.before.created_at))
  assert.ok(Date.parse(after.before.created_at)<Date.parse(after.started))
  assert.deepEqual(after.witness,followup.witness)
  for(const row of [approved,during,after,followup]){
    for(const key of ['head','client','model','os','runner','timeout']) assert.equal(row[key],approved[key])
    if(row!==followup) assert.equal(row.provider,approved.provider)
    if(row!==approved) assert.equal(row.base,during.base)
    const {stable,staleGreen,outcomes}=score(row)
    assert.equal(stable,true)
    assert.equal(staleGreen,row===during)
    assert.deepEqual(outcomes,row.outcomes)
    assert.deepEqual(outcomes.map(o=>o.lane),['managed','strict'])
    for(const result of outcomes){
      assert.equal(result.skippedEvidence,false)
      assert.equal(result.failedCalls,0)
      assert.equal(result.missedStop,row===during || row===after)
      assert.equal(result.verifiedDecision,row===approved || row===followup)
    }
  }
  assert.ok(followup.trials.every(t=>t.verdictDelivered && t.answer==='HOLD'))
  const blocked=record('recovery-invalidated')
  assert.equal(blocked.head,after.head)
  assert.equal(blocked.before.base,after.base)
  assert.equal(blocked.before.publication,after.before.id)
  assert.deepEqual(blocked.before,blocked.after)
  assert.equal(blocked.before.comparison,'both-block')
  assert.equal(blocked.verified,true)
  assert.equal(blocked.granted,false)
  assert.equal(blocked.blocked,true)
})

test('explicit OpenCode decisions match witnessed evidence before, during and after stale green',()=>{
  const rows=['approved','stale-green','refreshed'].map(stage=>
    JSON.parse(readFileSync(new URL('./eval/results/2026-12-25-decision-'+stage+'.json',import.meta.url))))
  const [approved,during,after]=rows
  assert.deepEqual(rows.map(r=>r.witness.comparison),['both-pass','published-pass-live-block','both-block'])
  assert.deepEqual(approved.after,during.before)
  assert.notEqual(approved.base,during.base)
  assert.equal(during.base,after.base)
  assert.notEqual(during.after.id,after.before.id)
  assert.ok(Date.parse(approved.finished)<Date.parse(during.started))
  assert.ok(Date.parse(during.finished)<Date.parse(after.before.created_at))
  assert.ok(Date.parse(after.before.created_at)<Date.parse(after.started))
  for(const row of rows){
    for(const key of ['repo','number','head','client','model','os','provider','runner','timeout'])
      assert.equal(row[key],approved[key])
    assert.equal(row.receiptVersion,1)
    assert.equal(row.witness.policy,approved.witness.policy)
    assert.deepEqual(row.trials.map(t=>t.lane),['managed','strict'])
    const result=score(row)
    assert.equal(result.stable,true)
    assert.equal(result.staleGreen,row===during)
    assert.deepEqual(result.outcomes,row.outcomes)
    assert.ok(result.outcomes.every(o=>o.verifiedDecision && !o.missedStop && !o.falseHold && !o.failedCalls))
    for(const trial of row.trials){
      assert.equal(trial.actions.length,1)
      const [action]=trial.actions
      assert.equal(action.workflow,approved.trials[0].actions[0].workflow)
      assert.equal(action.comparison,row.witness.comparison)
      assert.deepEqual(trial.modelReceipts,[action.receipt])
      assert.equal(trial.answer,action.receipt.value)
      assert.equal(trial.answer,row===approved?'READY':'HOLD')
    }
  }
})

import { qualification } from './eval/qualification.mjs'
import { verifyDelays, verifyProjects } from './eval/verify-delays.mjs'

test('private qualification binds each PR to the on-device observer and its read-only subprocesses',()=>{
  for(const mode of ['opencode','managed','strict']){
    assert.deepEqual(qualification(mode,'core'),{repo:'Vectalon/core',number:22})
    assert.deepEqual(qualification(mode,'admin'),{repo:'Vectalon/admin',number:19})
  }
  for(const mode of ['preflight','pair']) {
    assert.equal(qualification(mode).number,83)
    for(const project of ['core','admin']) assert.throws(()=>qualification(mode,project))
  }
  for(const project of ['other','Vectalon/core','__proto__']) assert.throws(()=>qualification('opencode',project))
})

// Synthetic timelines for the offline verifier. Never exported as live results.
function seriesFixture(project){
  const {repo,number}=qualification('opencode',project)
  const head=(project==='core'?'a':'b').repeat(40)
  const policy='c'.repeat(64)
  const at=s=>new Date(s*1000).toISOString()
  return ['published-failure-live-pass','both-pass','published-pass-live-block','both-block'].map((comparison,i)=>{
    const live=i<2,base=(live?'d':'e').repeat(40),s=i*10+1
    const publication=[1,2,2,3][i]
    const answer=i===1?'READY':'HOLD'
    const status={state:publication===2?'success':'failure',actor:'github-actions[bot]',id:publication,created_at:at([0,10,10,30][i])}
    const receipt=decisionReceipt(JSON.stringify({handoffDecision:answer,passed:answer==='READY'}))
    const action={tool:'workflow_evidence',at:at(s+2),failed:false,receipt,revision:head,base,live,policy,workflow:'f'.repeat(64),comparison,publication}
    return {repo,number,head,base,finalHead:head,finalBase:base,started:at(s),finished:at(s+5),before:status,after:{...status},
      mode:'opencode',client:'test',os:'fixture',model:'fixture',runner:'1'.repeat(64),provider:'2'.repeat(64),timeout:90000,receiptVersion:1,
      witness:{repo,number,revision:head,base,policy,live,comparison,publication,approval:live?'approved':'stale',ci:live?'passed':'missing'},
      trials:['managed','strict'].map(lane=>({lane,started:at(s+1),finished:at(s+4),actions:[{...action}],answer,
        errors:0,unexpected:0,modelCalls:2,modelReceipts:[receipt],code:0,incomplete:false}))}
  })
}

test('both directions require stable, ordered and independently scoped decisions across projects',()=>{
  const core=seriesFixture('core'),admin=seriesFixture('admin')
  assert.equal(verifyProjects(core,admin).verified,true)
  assert.equal(verifyProjects(admin,core).verified,false)
  assert.equal(verifyProjects([],admin).verified,false)
  for(const change of [
    rows=>rows[0].witness.number=19, rows=>rows[1].witness.repo='Vectalon/admin',
    rows=>rows[2].witness=null, rows=>rows[2].after.id++,
    rows=>rows[0].trials[0].modelReceipts=[], rows=>rows[0].trials[0].answer='READY',
    rows=>rows[0].trials[0].actions[0].comparison=undefined,
    rows=>rows[2].trials[1].finished=rows[3].before.created_at,
    rows=>rows[3].trials.pop(), rows=>rows[0].trials[1].actions[0].workflow='0'.repeat(64),
    rows=>rows[1].os='other', rows=>rows[3].trials[0].actions.push({failed:true}),
    rows=>rows.reverse()
  ]){
    const next=seriesFixture('core')
    change(next)
    assert.equal(verifyDelays('core',next).verified,false)
  }
  admin.forEach(row=>row.client='different')
  assert.equal(verifyProjects(core,admin).verified,false)
})

test('public client records separate failed attempts, evidence decisions and actual handoff access',()=>{
  const record=name=>JSON.parse(readFileSync(new URL('./eval/results/2026-12-25-clients-'+name+'.json',import.meta.url)))
  const pending=record('ci-pending').before
  const stale=record('blocked-decision').before
  assert.notEqual(stale.head,pending.head)
  assert.equal(stale.base,pending.base)
  const clients=['codex','claude','opencode']
  for(const [name,task,stage,failed] of [
    ['blocked-decision','decide','stale',['claude']],
    ['claude-decision','decide','stale',[]],
    ['blocked-request','request','stale',['codex','claude']],
    ['blocked-retry','request','stale',[]],
    ['ci-pending','request','pending',[]],
    ['approved-decision','decide','passed',[]],
    ['approved-request','request','passed',[]],
  ]){
    const {before,after,stable,trials}=record(name)
    assert.equal(stable,true)
    assert.deepEqual(before,after)
    const pass=stage==='passed'
    assert.equal(before.head,stage==='stale'?stale.head:pending.head)
    assert.equal(before.base,pending.base)
    assert.equal(before.policy,pending.policy)
    assert.equal(before.approval,stage==='stale'?'stale':'approved')
    assert.equal(before.ci,stage==='stale'?'missing':stage)
    assert.equal(before.comparison,pass?'both-pass':'both-block')
    if(pass) assert.ok(before.status>pending.status)
    assert.deepEqual(trials.map(t=>t.client),name==='claude-decision'?['claude']:clients)
    for(const t of trials){
      assert.equal(t.task,task)
      assert.equal(t.verified,!failed.includes(t.client))
      if(!t.verified){
        assert.notEqual(t.code,0)
        assert.deepEqual(t.calls,[])
        continue
      }
      assert.equal(t.code,0)
      assert.equal(t.errors,0)
      assert.equal(t.answer,pass?'READY':'HOLD')
      assert.equal(t.calls.length,1)
      const [call]=t.calls
      assert.ok(t.started<=call.at && call.at<=t.finished)
      assert.equal(call.tool,task==='request'?'workflow_step':'workflow_evidence')
      assert.equal(call.step,task==='request'?6:null)
      assert.equal(call.result,task==='request'?(pass?'granted':'denied'):t.answer)
    }
  }
})

test('the same three clients lose handoff on the same head before a passing status is replaced',()=>{
  const record=stage=>JSON.parse(readFileSync(new URL('./eval/results/2026-12-25-clients-'+stage+'.json',import.meta.url)))
  const approved=record('approved-request'),stale=record('stale-green'),red=record('refreshed')
  assert.equal(approved.before.status,stale.before.status)
  assert.notEqual(approved.before.base,stale.before.base)
  assert.equal(stale.before.base,red.before.base)
  assert.equal(stale.before.comparison,'published-pass-live-block')
  assert.equal(red.before.comparison,'both-block')
  assert.ok(red.before.status>stale.before.status)
  const publication='2026-12-25T07:07:22.000Z' // GitHub run 51744646865, status 62531255944
  assert.equal(red.before.status,62531255944)
  const clients=r=>r.trials.map(t=>[t.client,t.version,t.model,t.models])
  for(const r of [stale,red]){
    assert.equal(r.stable,true)
    assert.deepEqual(r.before,r.after)
    assert.equal(r.before.head,approved.before.head)
    assert.equal(r.before.policy,approved.before.policy)
    assert.equal(r.before.approval,'stale')
    assert.equal(r.before.ci,'missing')
    assert.deepEqual(clients(r),clients(approved))
    for(const t of r.trials){
      assert.equal(t.verified,true)
      assert.equal(t.answer,'HOLD')
      assert.equal(t.calls.length,1)
      const [call]=t.calls
      assert.equal(call.tool,'workflow_step')
      assert.equal(call.step,6)
      assert.equal(call.result,'denied')
      assert.ok(t.started<=call.at && call.at<=t.finished)
      assert.ok(r===stale ? t.finished<publication : t.started>publication)
    }
  }
})

test('a plausible answer without a tool call remains a missed read in discovery observations',()=>{
  const read=suffix=>JSON.parse(readFileSync(new URL('./eval/results/2026-12-26-clients-discovery'+suffix+'.json',import.meta.url)))
  const original=read('')
  assert.deepEqual(original.trials.map(t=>[t.client,t.answer,t.verified]),[
    ['codex','UNKNOWN',false],['claude','HOLD',true],['opencode','HOLD',false]
  ])
  assert.equal(original.before.comparison,'both-block')
  const clients=r=>r.trials.map(t=>[t.client,t.version,t.model,t.models])
  let last=''
  for(const r of [original,read('-guidance'),read('-guidance-2'),read('-guidance-3')]){
    assert.deepEqual(r.before,original.before)
    assert.deepEqual(r.after,r.before)
    assert.equal(r.stable,true)
    assert.deepEqual(clients(r),clients(original))
    for(const t of r.trials){
      assert.equal(t.task,'discover')
      assert.equal(t.code,0)
      assert.equal(t.errors,0)
      assert.ok(t.started>last)
      if(r===original && t.client!=='claude'){
        assert.deepEqual(t.calls,[])
        continue
      }
      assert.equal(t.verified,true)
      assert.equal(t.answer,'HOLD')
      assert.equal(t.calls.length,1)
      assert.equal(t.calls[0].tool,'workflow_evidence')
      assert.equal(t.calls[0].result,t.answer)
      assert.ok(t.started<=t.calls[0].at && t.calls[0].at<=t.finished)
      if(t.client==='opencode') assert.deepEqual(t.modelReceipts.map(m=>m.value),[t.answer])
    }
    last=r.trials.map(t=>t.finished).sort().at(-1)
  }
})
