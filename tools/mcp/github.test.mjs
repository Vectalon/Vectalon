import assert from 'node:assert/strict'
import { test } from 'node:test'
import { githubScope, inspect } from './github.mjs'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'

const sha = 'a'.repeat(40)
const args = ['demo/project','7',sha,'33','44']
const config = {steps:[{phase:'verification',checks:['build','test']}]}
const scope = githubScope(args,config)
const pr = {
  number:7, state:'open', draft:false, user:{id:11}, head:{sha},
  base:{repo:{full_name:'demo/project'},ref:'main'}, body:'private'
}
const run = {name:'build',app:{id:33},head_sha:sha,id:1,status:'completed',conclusion:'success',output:{text:'private'}}
const approval = {id:4,user:{id:44,type:'User'},commit_id:sha,state:'APPROVED',body:'private'}
function collect({runs=[run], reviews=[approval], first=pr, last=first, total=runs.length} = {}) {
  let calls=0
  return inspect(scope, async path => {
    if (path === 'demo/project/pulls/7') return ++calls === 1 ? first : last
    if (path === 'demo/project/pulls/7/reviews?per_page=100') return reviews
    assert.equal(path, 'demo/project/commits/' + sha + '/check-runs?filter=all&per_page=100')
    return {total_count:total, check_runs:runs}
  })
}
test('returns scoped observations without code, comments or a merge verdict', async () => {
  const data = await collect()
  assert.equal(data.review.status,'approved')
  assert.deepEqual(data.checks.map(c => c.status),['success','missing'])
  assert.doesNotMatch(JSON.stringify(data),/private|mergeable|ready/i)
})
test('CI results are pinned to exact labels, source and commit', async () => {
  for (const [runs, expected] of [
    [[{...run, name:'Build'}],'missing'], [[{...run, app:{id:10}}],'other-source'],
    [[run,run],'ambiguous'], [[{...run, head_sha:'old'}],'stale'],
    [[{...run,status:'queued'}],'pending'], [[{...run,conclusion:'skipped'}],'skipped'],
    [[{...run,conclusion:'failure'}],'failure'], [[{...run,conclusion:'private'}],'unknown'],
  ]) assert.equal((await collect({runs})).checks[0].status,expected)
})
test('old, withdrawn, automated and mismatched reviews do not confer approval', async () => {
  for (const [reviews,status] of [
    [[], 'missing'], [[{...approval,commit_id:'old'}],'stale'],
    [[approval,{...approval,state:'DISMISSED'}],'dismissed'],
    [[approval,{...approval,state:'CHANGES_REQUESTED'}],'changes_requested'],
    [[{...approval,user:{id:44,type:'Bot'}}],'missing'],
    [[{...approval,user:{id:45,type:'User'}}],'missing'],
    [[approval,{...approval,state:'COMMENTED'}],'approved'],
  ]) assert.equal((await collect({reviews})).review.status,status)
  assert.equal((await collect({ first:{...pr,user:{id:44}} })).review.status,'self-review')
})
test('withholds results on changing, incomplete, closed or mismatched PRs', async () => {
  for (const options of [
    {last:{...pr, head:{sha:'new'}}}, {first:{...pr, state:'closed'}},
    {first:{...pr,draft:true}}, {first:{...pr,number:8}}, {total:101},
    {reviews:Array(100).fill(approval)}, {last:{...pr,base:{...pr.base,ref:'other'}}}
  ]) assert.equal((await collect(options)).checks,undefined)
})
test('rejects untrusted scope arguments and empty requirements', () => {
  for(const values of [['demo/..',...args.slice(1)], ['other?x=1',...args.slice(1)], args.slice(0,4),
    [...args,'extra'],[args[0],'0',...args.slice(2)],[...args.slice(0,2),'HEAD',...args.slice(3)]]) {
    assert.throws(()=>githubScope(values,config))
  }
  assert.throws(()=>githubScope(args,{steps:[]}))
})
test('MCP does not accept agent-supplied evidence parameters', async t => {
  const client = new Client({name:'evidence-test',version:'1'})
  t.after(()=>client.close())
  const paths = ['./server.mjs','./example.json'].map(s=>fileURLToPath(new URL(s,import.meta.url)))
  await client.connect(new StdioClientTransport({command:process.execPath,args:[...paths,'--github',...args]}))
  assert.deepEqual((await client.listTools()).tools.map(t=>t.name),['workflow_step','workflow_evidence'])
  const result=await client.callTool({name:'workflow_evidence', arguments:{number:7, approved:true}})
  assert.equal(result.isError,true)
})
