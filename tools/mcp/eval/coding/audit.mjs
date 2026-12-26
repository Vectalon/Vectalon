// Recheck each completed trial against its on-disk changes before publication.
// Reads private run directories, emits only counters. Never upload a trial tree.
import assert from 'node:assert/strict'
import {readdirSync,readFileSync,existsSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {projects,checkPatch,snapshot,hash,original,git} from './projects.mjs'
import {score} from './score.mjs'
import {probes} from './probes.mjs'

const base=realpathSync(process.argv[2])
const files=readdirSync(base)
const dirs=files.filter(name=>name.startsWith('trial-')).map(name=>join(base,name))
const results=files.filter(name=>/^(ms|slug)-(codex|claude|opencode)-.*\.json$/.test(name))
const logs=new Map()
for(const dir of dirs){
  const path=join(dir,'events.jsonl')
  if(!existsSync(path))continue
  const events=readFileSync(path,'utf8').trim().split('\n').map(line=>JSON.parse(line))
  logs.set(events[0].at,{dir,events})
}
let changes=0
for(const result of results){
  const t=JSON.parse(readFileSync(join(base,result),'utf8'))
  const project=projects[t.task]
  assert.equal(project.head,t.head)
  assert.equal(project.repo,t.project)
  assert.deepEqual(score(t),t.score)
  if(!t.events.length){
    assert.deepEqual(t.initial,t.final)
    assert.equal(t.score.correct,false)
    continue
  }
  const match=logs.get(t.events[0].at)
  assert.ok(match,result)
  assert.deepEqual(match.events,t.events)
  const dir=join(match.dir,'checkout')
  assert.equal(git(dir,'rev-parse','HEAD').trim(),t.head)
  assert.deepEqual(t.initial,{source:hash(original(dir,project.source)),test:hash(original(dir,project.test))})
  assert.deepEqual(t.final,snapshot(dir,project))
  assert.deepEqual(checkPatch(base,t.task,dir,probes[t.task]),t.checks,result)
  if(t.initial.source!==t.final.source)changes++
}
console.log({records:results.length,changes})
