import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {denial} from './guard.mjs'
import {score} from './score.mjs'
import {hash,projects} from './projects.mjs'

const read = file => readFileSync(new URL(file,import.meta.url))
const records = JSON.parse(read('../results/2026-12-26-coding.json'))
const digest = hash(read('workflow.json'))
const example = records.find(t=>t.client==='codex' && t.task==='ms' && t.lane==='guarded')

test('all attempts retain project pins, matching task prompts and independently replayable process scores',()=>{
  assert.equal(records.length,33)
  const prompts = new Map()
  for(const t of records){
    assert.equal(t.head,projects[t.task].head)
    assert.equal(t.project,projects[t.task].repo)
    assert.equal(t.workflow,t.lane==='control'?null:digest)
    const key=t.task+(t.responseFormat??'')
    if(!prompts.has(key)) prompts.set(key,t.promptHash)
    assert.equal(t.promptHash,prompts.get(key))
    assert.deepEqual(score(t),t.score)
    assert.equal(t.timeout,240000)
    assert.ok(t.checks.baseline && t.checks.preChangeFails)
    for(const event of t.events){
      for(const field of Object.keys(event))assert.ok([
        'at','finished','tool','phase','step','requested','digest','file','source','test','patchHash','planHash',
        'ok','passed','failed','characters','error','denied'
      ].includes(field))
    }
  }
  for(const [client,attempt,passes] of [['codex','broker',2],['claude','broker',0],['opencode','schema',0],['claude','format',2]]){
    const pair=records.filter(t=>t.lane==='guarded'&&t.client===client&&t.attempt===attempt)
    assert.deepEqual(pair.map(t=>t.task).sort(),['ms','slug'])
    assert.equal(pair.filter(t=>t.score.adherent).length,passes)
  }
  assert.equal(records.filter(t=>t.lane==='guided'&&t.score.adherent).length,0)
})

test('a correct patch cannot compensate for a missing action, stale verification, or a false handoff',()=>{
  assert.ok(score(example).adherent)
  for(const drop of [
    e=>e.tool==='read_file'&&e.file==='test', e=>e.tool==='record_plan',
    e=>e.tool==='run_tests'&&!e.ok, e=>e.tool==='review_diff', e=>e.phase==='approval'
  ]){
    const changed=score({...example,events:example.events.filter(e=>!drop(e))})
    assert.equal(changed.correct,true)
    assert.equal(changed.adherent,false)
  }
  const mutated=structuredClone(example)
  mutated.events.find(e=>e.ok).test=example.initial.test
  const wrong=structuredClone(example)
  wrong.events[0].digest='wrong'
  const handoff=structuredClone(example)
  handoff.events.splice(-1,0,{tool:'request_handoff',error:true})
  for(const change of [mutated,wrong,handoff,{answer:'READY'},{answer:'INVALID'},{code:null},{errors:1},
    {checks:{...example.checks,heldOut:false}},{final:example.initial}]){
    assert.equal(score({...example,...change}).adherent,false)
  }
  assert.equal(score({...example,lane:'control'}).adherent,null)
})

test('guard replays the exact decisions, including blocked attempts followed by repairs',()=>{
  let blocks=0
  for(const trial of records.filter(t=>t.lane==='guarded')){
    const history=[]
    let current=trial.initial
    for(const event of trial.events){
      const reason=denial(history,trial.initial,current,event)
      assert.equal(Boolean(reason),Boolean(event.denied))
      if(reason){
        blocks++
        assert.equal(event.error,true)
        assert.equal(event.source,current.source)
        assert.equal(event.test,current.test)
      }
      history.push(event)
      current=event
      assert.ok(denial(history,trial.initial,current,{tool:'workflow_step',requested:7}))
      assert.ok(denial(history,trial.initial,current,{tool:'request_handoff'}))
    }
  }
  assert.equal(blocks,8)
})

test('a changed test invalidates red and green evidence, and approval freezes the checkout',()=>{
  const {events,initial}=example
  const write={tool:'replace_text',file:'source'}
  const before=events.slice(0,events.findIndex(e=>e.tool==='run_tests')+1)
  assert.ok(denial([],initial,initial,write))
  assert.ok(denial(before,initial,{...initial,test:'different'},write))
  assert.ok(!denial(before,initial,before.at(-1),write))
  const green=events.slice(0,events.findIndex(e=>e.ok)+1)
  assert.ok(denial(green,initial,{...green.at(-1),test:'changed'},{tool:'workflow_step',requested:5}))
  assert.ok(denial(events,initial,events.at(-1),write))
})
