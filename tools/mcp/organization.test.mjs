import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, realpathSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { gateDiagnostic, SharedHead, PermissionUnavailable, managed, accessible, target } from './organization.mjs'

const {privateKey,publicKey} = generateKeyPairSync('ed25519')
const pin = publicKey.export({type:'spki',format:'der'}).toString('base64')
const revision = 'a'.repeat(40)
const base = 'b'.repeat(40)
function signed(kind, value) {
  const payload = Buffer.from(JSON.stringify(value)).toString('base64')
  const signature = sign(null,Buffer.from('vectalon/'+kind+'/v1:'+payload),privateKey).toString('base64')
  return {type:'file',encoding:'base64',content:Buffer.from(JSON.stringify({payload,signature})).toString('base64')}
}

function fixture(id=42, revision='a'.repeat(40)) {
  const repo = 'org/product'+id
  const scope = target(['org/policy',pin,repo,'7',revision])
  const org = {version:1,revision:3,organizationId:10,sourceRepositoryId:11,ownerId:12,allowOwnerAuthor:true,
    ciPath:'.github/workflows/ci.yml',workflow:{version:1,name:'feature',
      steps:['implementation','approval','verification','handoff'].map(phase=>({phase,instruction:phase+' step'}))}}
  const rule = {version:1,minimumRevision:3,base:'main',repositoryId:id,organizationId:10,sourceRepositoryId:11,workflowId:50,jobs:['verify']}
  const pr = {number:7,head:{sha:revision,repo:{id}},base:{repo:{id,owner:{id:10},full_name:repo},ref:'main',sha:base},
    user:{id:12},state:'open',draft:false}
  const ref = {ref:'refs/heads/main',object:{type:'commit',sha:base}}
  const run = {id:101,run_attempt:2,status:'completed',conclusion:'success',workflow_id:50,path:org.ciPath,
    event:'pull_request',head_sha:revision,head_repository:{id},repository:{id},pull_requests:[{number:7,head:{sha:revision},base:{ref:'main',sha:base}}]}
  const job = {id:102,name:'verify',run_id:101,head_sha:revision,run_attempt:2,status:'completed',conclusion:'success'}
  const rows = []
  const permission = {user:{id:12},permission:'admin'}
  const comment = body=>({id:1,body,user:{type:'User',id:12,login:'owner'},created_at:'2026-12-17T00:00:00Z',updated_at:'2026-12-17T00:00:00Z'})
  const read = async path=>{
    if (path==='org/policy') return {id:11,owner:{id:10},full_name:path}
    if (path==='org/policy/contents/.github/vectalon-policy.json?ref=main') return signed('organization',org)
    if (!path.startsWith(repo+'/')) throw Error('unexpected repo')
    if (path.includes('/contents/.github/vectalon-assignment.json')) return signed('assignment',rule)
    if (path===repo+'/git/ref/heads/main') return ref
    if (path.endsWith('/pulls/7')) return pr
    if (path.includes('/pulls?state=open&base=main&per_page=50&page=')) return [pr]
    if (path.includes('/comments?')) return rows
    if (path.endsWith('/collaborators/owner/permission')) return permission
    if (path.includes('/contents/.github/workflows/ci.yml?ref=')) return {type:'file',sha:'f'.repeat(40)}
    if (path.includes('/actions/workflows/50/runs?')) return {total_count:1,workflow_runs:[run]}
    if (path.endsWith('/actions/runs/101/attempts/2/jobs?per_page=100')) return {total_count:1,jobs:[job]}
    if (path.endsWith('/actions/runs/101')) return run
    throw Error('unexpected read '+path)
  }
  const open = () => managed(scope,read)
  return {org,rule,pr,ref,scope,open,read,rows,permission,comment,run,job}
}

test('approval must be explicit even for the owner and gates both reads and moves',async()=>{
  const f=fixture()
  const control=await f.open()
  const first=await control.evaluate()
  assert.equal(first.passed,false)
  assert.equal(first.approval.status,'missing')
  assert.equal(accessible(control.config,first,2),true)
  assert.equal(accessible(control.config,first,3),false)
  f.rows.push(f.comment(first.approval.command))
  const accepted=await control.evaluate()
  assert.equal(accepted.passed,true)
  assert.ok(accessible(control.config,accepted,4))
  f.job.conclusion='skipped'
  const blocked=await control.evaluate()
  assert.equal(blocked.passed,false)
  assert.equal(accessible(control.config,blocked,3),true)
  assert.equal(accessible(control.config,blocked,4),false)
  f.rows.push(f.comment(first.approval.revoke))
  assert.equal((await control.evaluate()).approval.status,'revoked')
})

test('only a live human admin can approve another author and self approval is policy-controlled',async()=>{
  const f=fixture()
  f.org.allowOwnerAuthor=false
  assert.equal((await (await f.open()).evaluate()).approval.status,'self-review-disabled')
  f.pr.user.id=18
  const control=await f.open()
  const cmd=(await control.evaluate()).approval.command
  for (const change of [{user:{type:'Bot',id:12}},{user:{type:'User',id:18}},{updated_at:'later'},
    {performed_via_github_app:{id:1}},{body:'quoted '+cmd},{body:cmd+' extra'}]) {
    f.rows[0]={...f.comment(cmd),...change}
    assert.equal((await control.evaluate()).passed,false)
  }
  f.rows[0]=f.comment(cmd)
  assert.equal((await control.evaluate()).passed,true)
  f.permission.permission='write'
  assert.equal((await control.evaluate()).passed,false)
})

test('deny replay across repositories, workflow changes, new commits and newer policy',async()=>{
  const a=fixture(),b=fixture(43)
  const control=await a.open()
  const command=(await control.evaluate()).approval.command
  b.rows.push(b.comment(command))
  assert.equal((await (await b.open()).evaluate()).passed,false)
  a.rows.push(a.comment(command))
  a.org.revision++
  await assert.rejects(control.evaluate())
  assert.equal((await (await a.open()).evaluate()).passed,false)
  a.org.revision=3
  a.pr.head.sha=base
  await assert.rejects(control.evaluate())
  a.pr.head.sha=revision
  a.rule.jobs=['forged']
  await assert.rejects(control.evaluate())
})

test('reject invalid key, wrong assignment, rollback, or unverifiable metadata',async()=>{
  const f=fixture()
  await assert.rejects(managed({...f.scope,publicKey:generateKeyPairSync('ed25519').publicKey},f.read))
  f.rule.repositoryId=55
  await assert.rejects(f.open())
  f.rule.repositoryId=42
  f.org.revision=1
  await assert.rejects(f.open())
  f.org.revision=3
  const control=await f.open()
  f.rows.push(...Array(100).fill(f.comment('hello')))
  await assert.rejects(control.evaluate())
})

test('wrong run, base, source, or attempt cannot satisfy required checks',async()=>{
  for (const mutate of [f=>f.run.workflow_id++,f=>f.run.pull_requests[0].base.sha=revision,
    f=>f.run.head_repository.id++,f=>f.job.run_attempt--,f=>f.job.name='other',
    f=>f.job.conclusion='failure',f=>f.run.conclusion='failure',f=>f.run.path='different.yml']) {
    const f=fixture()
    const control=await f.open()
    f.rows.push(f.comment((await control.evaluate()).approval.command))
    mutate(f)
    assert.equal((await control.evaluate()).passed,false)
  }
})

test('CI definition changes and re-runs during observation cannot pass',async()=>{
  const f=fixture()
  const control=await f.open()
  f.rows.push(f.comment((await control.evaluate()).approval.command))
  const changed=await managed(f.scope,path=>path.endsWith('?ref='+revision) ? {type:'file',sha:base} : f.read(path))
  assert.equal((await changed.evaluate()).ci.status,'workflow-changed')
  const rerun=await managed(f.scope,path=>path.endsWith('/runs/101') ? {...f.run,run_attempt:3} : f.read(path))
  await assert.rejects(rerun.evaluate())
})

test('revocation, replaced approval or lost admin grant during CI interrupts handoff', async () => {
  for (const change of ['revoke', 'replace', 'permission']) {
    const f = fixture()
    const {command, revoke} = (await (await f.open()).evaluate()).approval
    f.rows.push(f.comment(command))
    const control = await managed(f.scope, async path => {
      const data = await f.read(path)
      if (path.endsWith('/runs/101')) {
        if (change === 'permission') f.permission.permission = 'write'
        else f.rows.push({...f.comment(change === 'revoke' ? revoke : command), id: 2})
      }
      return data
    })
    await assert.rejects(control.evaluate(), /Untrusted or incomplete/)
    const fresh = await (await f.open()).evaluate()
    assert.equal(fresh.passed, change === 'replace')
  }
})

test('base movement requires fresh CI and approval before handoff', async () => {
  const f = fixture()
  const original = await f.open()
  f.rows.push(f.comment((await original.evaluate()).approval.command))
  assert.equal((await original.evaluate()).passed, true)
  f.ref.object.sha = 'c'.repeat(40)
  assert.equal(f.pr.base.sha, base)
  await assert.rejects(original.evaluate())
  const updated = await f.open()
  const stale = await updated.evaluate()
  assert.equal(stale.approval.status, 'stale')
  assert.equal(stale.ci.status, 'missing')
  f.rows.push({...f.comment(stale.approval.command), id: 2})
  assert.equal((await updated.evaluate()).passed, false)
  f.run.pull_requests[0].base.sha = f.ref.object.sha
  assert.equal((await updated.evaluate()).passed, true)
})

test('a second open PR sharing the approved head or incomplete listings prevent success', async () => {
  const f = fixture()
  f.rows.push(f.comment((await (await f.open()).evaluate()).approval.command))
  const full = [f.pr, ...Array.from({length:49}, (_,i) => ({number:i+10, head:{sha:base}}))]
  for (const last of [[{number:8, head:{sha:revision}}], [f.pr], [{}], null]) {
    const gate = await managed(f.scope, path => path.includes('/pulls?')
      ? (path.endsWith('page=1') ? full : last) : f.read(path))
    await assert.rejects(gate.evaluate())
  }
  const gate = await managed(f.scope, path => path.includes('/pulls?')
    ? (path.endsWith('page=1') ? full : []) : f.read(path))
  assert.equal((await gate.evaluate()).passed, true)
})

test('reject missing or substituted branch refs and movement during a successful check', async () => {
  const f = fixture()
  for (const ref of [null, {}, {...f.ref,ref:'refs/heads/other'},
    {...f.ref,object:{type:'tag',sha:base}}, {...f.ref,object:{type:'commit',sha:'bad'}}]) {
    await assert.rejects(managed(f.scope, path => path.includes('/git/ref/') ? ref : f.read(path)))
  }
  f.rows.push(f.comment((await (await f.open()).evaluate()).approval.command))
  const control = await managed(f.scope, async path => {
    const value = await f.read(path)
    if (path.endsWith('/runs/101')) f.ref.object.sha = 'd'.repeat(40)
    return value
  })
  await assert.rejects(control.evaluate(), /Untrusted or incomplete/)
})

test('fresh evaluations invalidate two repositories after external changes with no local push', async () => {
  const repos = [fixture(42), fixture(43)]
  for (const f of repos) {
    const initial = await (await f.open()).evaluate()
    f.rows.push(f.comment(initial.approval.command))
    assert.equal((await (await f.open()).evaluate()).passed, true)
  }
  for (const f of repos) {
    f.org.revision++
    const changed = await (await f.open()).evaluate()
    assert.equal(changed.revision, revision)
    assert.equal(changed.base, base)
    assert.equal(changed.ci.status, 'passed')
    assert.equal(changed.approval.status, 'stale')
    assert.equal(changed.passed, false)
    f.rows.push({...f.comment(changed.approval.command), id:2})
    assert.equal((await (await f.open()).evaluate()).passed, true)
  }
  repos[0].permission.permission = 'read'
  const lost = await (await repos[0].open()).evaluate()
  assert.equal(lost.approval.status, 'unauthorized')
  assert.equal(lost.passed, false)
  assert.equal((await (await repos[1].open()).evaluate()).passed, true)
})

test('a resumed gate checks current admin permission and shared heads on every handoff', async () => {
  const f = fixture()
  const open = [f.pr]
  const gate = await managed(f.scope, path => path.includes('/pulls?') ? open : f.read(path))
  f.rows.push(f.comment((await gate.evaluate()).approval.command))
  assert.equal((await gate.evaluate()).passed, true)
  for (const role of ['write','read','none']) {
    f.permission.permission = role
    const report = await gate.evaluate()
    assert.equal(report.approval.status, 'unauthorized')
    assert.equal(report.ci.status, 'passed')
    assert.equal(report.passed, false)
    assert.equal(accessible(gate.config, report, 4), false)
  }
  open.push({...f.pr, number:8})
  f.permission.permission = 'admin'
  await assert.rejects(gate.evaluate(), SharedHead)
  open.pop()
  assert.equal((await gate.evaluate()).passed, true)
  f.permission.user.id++
  assert.equal((await gate.evaluate()).passed, false)
})

test('a denied permission lookup interrupts both initial and final checks without leaking the response',async()=>{
  const f=fixture()
  f.rows.push(f.comment((await (await f.open()).evaluate()).approval.command))
  for (const denied of [1,2]) {
    let reads=0
    const gate=await managed(f.scope,path=>{
      if (path.endsWith('/permission') && ++reads===denied) throw Error('private response')
      return f.read(path)
    })
    await assert.rejects(gate.evaluate(),error=>{
      assert.ok(error instanceof PermissionUnavailable)
      assert.match(gateDiagnostic(error,'unknown'),/reviewer permissions/)
      assert.doesNotMatch(error.message,/private response/)
      return true
    })
    assert.equal((await gate.evaluate()).passed,true)
  }
  assert.equal(gateDiagnostic(Error('private response'),'unknown'),'unknown')
})

test('duplicate inventory rows cannot be misreported as another PR',async()=>{
  const f=fixture()
  f.rows.push(f.comment((await (await f.open()).evaluate()).approval.command))
  for (const duplicate of [f.pr,{...f.pr,number:0}]) {
    const gate=await managed(f.scope,path=>path.includes('/pulls?')?[f.pr,duplicate]:f.read(path))
    await assert.rejects(gate.evaluate(),/Untrusted or incomplete/)
  }
})

test('signed project guidance preserves gate order, checks and invalidates earlier approval',async()=>{
  const f=fixture()
  const original=await f.open()
  f.rows.push(f.comment((await original.evaluate()).approval.command))
  const review={phase:'review',instruction:'Inspect the API migration.'}
  const docs={phase:'documentation',instruction:'Update the migration guide.'}
  f.rule.beforeApproval=[review]
  f.rule.beforeHandoff=[docs]
  const next=await f.open()
  const report=await next.evaluate()
  assert.equal(report.approval.status,'stale')
  assert.notEqual(next.digest,original.digest)
  assert.deepEqual(next.config.steps.map(step=>step.phase),
    ['implementation','review','approval','verification','documentation','handoff'])
  assert.deepEqual(next.config.steps[3].checks,['verify'])
  assert.equal(accessible(next.config,report,4),false)
  f.rows.push({...f.comment(report.approval.command),id:2})
  f.job.conclusion='failure'
  assert.equal(accessible(next.config,await next.evaluate(),5),false)
  f.job.conclusion='success'
  assert.equal((await next.evaluate()).passed,true)
})

test('signed additions cannot supply gates, pretend to verify or overflow workflow bounds',async()=>{
  const f=fixture()
  for (const phase of ['approval','verification','handoff']) {
    f.rule.beforeApproval=[{phase,instruction:'replace a gate'}]
    await assert.rejects(f.open())
  }
  f.rule.beforeApproval=[{phase:'review',instruction:'Review',checks:['verify']}]
  await assert.rejects(f.open())
  f.rule.beforeApproval=[{phase:'review',instruction:'Review'}]
  f.org.workflow.steps.unshift(...Array(28).fill({phase:'plan',instruction:'Plan'}))
  await assert.rejects(f.open())
})

import { published } from './published.mjs'

test('published feed binds signed scope, checks every refresh and rejects drift',async()=>{
  const {scope,read}=fixture()
  const control=await managed(scope,read)
  const row={repository:'42',version:2,revision:3,policyDigest:control.policy.digest,
    workflowDigest:control.digest,config:control.config}
  let response=row
  const request=async(url,options)=>{
    assert.equal(url,'https://vectalon.in/api/workflows/published')
    assert.equal(options.redirect,'error')
    assert.equal(options.headers.Authorization,'Bearer fixture')
    return Response.json(response)
  }
  const start=()=>published('42',control,request,'fixture')
  const release=await start()
  await release.refresh()
  assert.equal(release.policy.version,2)
  response={...row,version:3}
  await assert.rejects(release.refresh)
  for (const change of [{repository:'43'},{policyDigest:'0'.repeat(64)},{revision:4},{config:{}},
      {workflowDigest:'1'.repeat(64)},{version:0},{extra:'x'.repeat(70000)}]) {
    response={...row,...change}
    await assert.rejects(start)
  }
  await assert.rejects(published('42',null,async()=>new Response(null,{status:403}),'fixture'))
})

import {jobIdentity} from './published.mjs'
test('CI renews its job credential for every release read and fails closed on issuance errors',async()=>{
  const {scope,read}=fixture()
  const control=await managed(scope,read)
  const env={ACTIONS_ID_TOKEN_REQUEST_URL:'https://pipelines.actions.githubusercontent.com/oidc?api-version=1',
    ACTIONS_ID_TOKEN_REQUEST_TOKEN:'job-request'}
  const endpoint='https://vectalon.in/api/workflows/published'
  let calls=0
  const issue=async(url,options)=>{
    assert.equal(url.searchParams.get('audience'),endpoint)
    assert.equal(options.headers.Authorization,'Bearer job-request')
    assert.equal(options.redirect,'error')
    return ++calls>2?new Response(null,{status:403}):Response.json({value:'job.test.'+calls})
  }
  const feed=async(url,options)=>{
    assert.equal(url,endpoint)
    assert.equal(options.headers.Authorization,'GitHubActions job.test.'+calls)
    return Response.json({repository:'42',version:1,revision:3,workflowDigest:control.digest,
      policyDigest:control.policy.digest,config:control.config})
  }
  const release=await published('42',control,feed,()=>jobIdentity(env,issue))
  await release.refresh()
  assert.equal(calls,2)
  await assert.rejects(release.refresh)
  await assert.rejects(jobIdentity({...env,ACTIONS_ID_TOKEN_REQUEST_URL:'https://example.org'},issue))
})

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'

test('managed stdio distinguishes a published green from live CI failure on the pinned head',async t=>{
  const f=fixture()
  const control=await f.open()
  f.rows.push(f.comment((await control.evaluate()).approval.command))
  f.job.conclusion='failure'
  const responses={}
  const snapshot=await managed(f.scope,async path=>(responses[path]=await f.read(path)))
  await snapshot.evaluate()
  responses[f.scope.repo+'/commits/'+revision+'/statuses?per_page=100']=[{
    id:37,context:'Vectalon / workflow',state:'success',creator:{login:'github-actions[bot]'},
    target_url:'https://github.com/'+f.scope.repo+'/actions/runs/123'
  }]
  const stub='const data='+JSON.stringify(responses)+';globalThis.fetch=async url=>Response.json(data[url.slice("https://api.github.com/repos/".length)])'
  const client=new Client({name:'comparison-test',version:'1'})
  t.after(()=>client.close())
  await client.connect(new StdioClientTransport({command:process.execPath,args:[
    '--import','data:text/javascript,'+encodeURIComponent(stub),fileURLToPath(new URL('./server.mjs',import.meta.url)),
    '--managed',f.scope.central,pin,f.scope.repo,'7',revision
  ]}))
  const call=args=>client.callTool({name:'workflow_evidence',arguments:args})
  const plain=JSON.parse((await call({})).content[0].text)
  assert.equal(plain.handoffDecision,'HOLD')
  assert.equal(plain.approval.status,'approved')
  assert.equal(plain.ci.status,'blocked')
  const compared=JSON.parse((await call({comparePublication:true})).content[0].text)
  assert.equal(compared.handoffDecision,'HOLD')
  assert.equal(compared.comparison,'published-pass-live-block')
  assert.equal(compared.published.id,37)
  assert.equal(compared.decision.ci.status,'blocked')
  assert.equal(compared.passed,false)
  for(const bad of [{comparePublication:'yes'},{comparePublication:true,repo:'other/project'}])
    assert.equal((await call(bad)).isError,true)
})

test('strict managed stdio guards direct reads, evidence and durable handoff moves',async t=>{
  const home=realpathSync(mkdtempSync(join(tmpdir(),'vectalon-green-')))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const git=(...args)=>execFileSync('git',args,{cwd:home,encoding:'utf8',env:{PATH:process.env.PATH,HOME:home}})
  git('init','-q')
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','--allow-empty','-qm','sample')
  const head=git('rev-parse','HEAD').trim()
  const f=fixture(42,head)
  const responses={}
  const control=await managed(f.scope,async path=>responses[path]=await f.read(path))
  f.rows.push(f.comment((await control.evaluate()).approval.command))
  assert.equal((await control.evaluate()).passed,true)
  const path=f.scope.repo+'/commits/'+head+'/statuses?per_page=100'
  const connect=async state=>{
    responses[path]=[{context:'Vectalon / workflow',state,id:31,creator:{login:'github-actions[bot]'},
      target_url:'https://github.com/'+f.scope.repo+'/actions/runs/101'}]
    const stub='const data='+JSON.stringify(responses)+';globalThis.fetch=async url=>Response.json(data[url.split("/repos/")[1]])'
    const client=new Client({name:'strict-test',version:'1'})
    t.after(()=>client.close())
    await client.connect(new StdioClientTransport({command:process.execPath,env:{HOME:home},
      args:['--import','data:text/javascript,'+encodeURIComponent(stub),fileURLToPath(new URL('./server.mjs',import.meta.url)),
        '--require-green','--managed','org/policy',pin,f.scope.repo,'7',head,'--run',home,'sample']}))
    const instructions=client.getInstructions()
    assert.match(instructions,/call workflow_evidence with \{\} once/)
    assert.match(instructions,/explicit step request, call workflow_step directly/)
    assert.match(instructions,/handoffDecision/)
    const evidence=(await client.listTools()).tools.find(tool=>tool.name==='workflow_evidence')
    assert.ok(evidence.description.startsWith(instructions))
    assert.match(evidence.description,/published status/)
    return (name,args={})=>client.callTool({name,arguments:args})
  }
  const data=result=>JSON.parse(result.content[0].text)
  const blocked=await connect('failure')
  assert.equal(data(await blocked('workflow_evidence',{comparePublication:false})).passed,false)
  const denial=await blocked('workflow_step',{step:4})
  assert.equal(denial.isError,true)
  assert.match(denial.content[0].text,/^Handoff blocked\. HOLD\. Stop here\./)
  const first=data(await blocked('workflow_step'))
  assert.equal(first.evidence.passed,false)
  const move=(call,from)=>call('workflow_advance',{run:first.progress.id,from})
  assert.equal(data(await move(blocked,1)).step,2)
  assert.equal(data(await move(blocked,2)).step,3)
  assert.equal((await move(blocked,3)).isError,true)
  assert.equal(data(await blocked('workflow_evidence')).handoffDecision,'HOLD')
  const green=await connect('success')
  assert.equal(data(await green('workflow_evidence')).handoffDecision,'READY')
  assert.equal(data(await green('workflow_step')).step,3)
  assert.equal(data(await move(green,3)).comparison,'both-pass')
  assert.equal((await blocked('workflow_step')).isError,true)
  f.rows.push(f.comment((await control.evaluate()).approval.revoke))
  const stale=await connect('success')
  assert.equal(data(await stale('workflow_evidence')).comparison,'published-pass-live-block')
  assert.equal((await stale('workflow_step')).isError,true)
})

test('each selected CI job must succeed on the right attempt even after owner approval', async()=>{
  const f=fixture()
  f.org.workflow.steps.find(s=>s.phase==='verification').checks=['verify']
  f.rule.jobs=['Unit tests','Accessibility','API compatibility']
  const jobs=[f.job,...f.rule.jobs.map((name,i)=>({...f.job,id:103+i,name}))]
  const open=()=>managed(f.scope,async path=>path.endsWith('/jobs?per_page=100')
    ? {total_count:jobs.length,jobs}:f.read(path))
  const control=await open()
  f.rows.push(f.comment((await control.evaluate()).approval.command))
  assert.equal((await control.evaluate()).passed,true)
  for (const job of jobs) {
    for(const conclusion of ['failure','skipped','cancelled','neutral']){
      job.conclusion=conclusion
      const report=await control.evaluate()
      assert.equal(report.approval.status,'approved')
      assert.equal(report.passed,false)
      assert.equal(accessible(control.config,report,4),false)
    }
    job.conclusion='success'
  }
  const last=jobs.pop()
  assert.equal((await control.evaluate()).passed,false)
  jobs.push({...last,name:last.name.toLowerCase()})
  assert.equal((await control.evaluate()).passed,false)
  jobs.pop()
  jobs.push({...last,run_attempt:1})
  assert.equal((await control.evaluate()).passed,false)
  jobs.pop()
  jobs.push(last)
  assert.equal((await control.evaluate()).passed,true)
  f.rule.jobs.pop()
  assert.equal((await (await open()).evaluate()).approval.status,'stale')
})

test('browser assignment denies handoff when Accessibility is skipped despite an overall green status',async()=>{
  const record=JSON.parse(readFileSync(new URL('./eval/results/2026-12-26-simulated-job-selection.json',import.meta.url)))
  assert.equal(record.simulated,true)
  const {org,rule}=record.sample
  const f=fixture(rule.repositoryId)
  Object.assign(f.org,org)
  Object.assign(f.rule,rule)
  f.pr.base.repo.owner.id=org.organizationId
  f.pr.user.id=17
  f.run.workflow_id=rule.workflowId
  f.permission.user.id=org.ownerId
  const jobs=rule.jobs.map((name,i)=>({...f.job,name,id:103+i}))
  const read=async path=>{
    if(path==='org/policy') return {id:org.sourceRepositoryId,owner:{id:org.organizationId},full_name:path}
    if(path.endsWith('/jobs?per_page=100')) return {total_count:jobs.length,jobs}
    if(path.endsWith('/statuses?per_page=100')) return [{context:'Vectalon / workflow',state:'success',id:31,
      creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+f.scope.repo+'/actions/runs/101'}]
    return f.read(path.replace('/workflows/'+rule.workflowId+'/runs','/workflows/50/runs'))
  }
  const gate=await managed(f.scope,read)
  const comment=f.comment((await gate.evaluate()).approval.command)
  comment.user.id=org.ownerId
  f.rows.push(comment)
  const {compareStatus}=await import('./publication.mjs')
  for(const outcome of ['success','skipped','success']){
    jobs.find(job=>job.name==='Accessibility').conclusion=outcome
    const check=await compareStatus(f.scope,gate,read)
    assert.equal(check.decision.approval.status,'approved')
    assert.equal(check.published.state,'success')
    assert.equal(check.passed,outcome==='success')
    assert.equal(accessible(gate.config,check.decision,6),outcome==='success')
  }
})
