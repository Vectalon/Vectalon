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
