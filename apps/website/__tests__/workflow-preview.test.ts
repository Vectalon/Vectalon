import { previewWorkflow, withRequiredJobs } from '../lib/workflow-preview'
import { createHash } from 'node:crypto'

const steps=['plan','approval','verification','handoff'].map(phase=>({phase,instruction:phase}))
const org={version:1,revision:2,ownerId:7,organizationId:3,sourceRepositoryId:4,allowOwnerAuthor:false,
  ciPath:'.github/workflows/ci.yml',workflow:{version:1,name:'change',steps}}
const review={phase:'review',instruction:'Inspect schema'}
const rule={version:1,repositoryId:9,organizationId:3,sourceRepositoryId:4,minimumRevision:2,base:'main',
  workflowId:51,jobs:['verify'],beforeApproval:[review]}
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

test('preview keeps repository guidance separate from mandatory gates and preserves digest order',async()=>{
  const result=await previewWorkflow(org,rule)
  expect(result.steps.filter(step=>step.local)).toEqual([{...review,local:true}])
  expect(result.policyDigest).toEqual(hash([org,rule]))
  expect(result.workflowDigest).toEqual(hash({...org.workflow,steps:[steps[0],review,steps[1],{...steps[2],checks:['verify']},steps[3]]}))
  expect(org.workflow.steps).toHaveLength(4)
})

test('preview rejects mismatched policy, gate replacement and too many combined steps',async()=>{
  for (const change of [{organizationId:12},{minimumRevision:3},{beforeApproval:[{...review,phase:'verification'}]}]) {
    await expect(previewWorkflow(org,{...rule,...change})).rejects.toThrow()
  }
  const long={...org.workflow,steps:[...Array(28).fill(review),...steps]}
  await expect(previewWorkflow({...org,workflow:long},rule)).rejects.toThrow(/32/)
})

test('selecting real CI jobs preserves all existing gates and changes the signed input',async()=>{
  const organization={...org,workflow:{...org.workflow,steps:steps.map(s=>
    s.phase==='verification'?{...s,checks:['baseline']}:s)}}
  const next=withRequiredJobs(rule,['API compatibility','Web tests (Safari)'])
  const updated=await previewWorkflow(organization,next)
  expect(updated.steps.find(s=>s.phase==='verification')?.checks)
    .toEqual(['baseline','verify','API compatibility','Web tests (Safari)'])
  expect(next.beforeApproval).toEqual([review])
  expect(updated.policyDigest).not.toBe((await previewWorkflow(organization,rule)).policyDigest)
  expect(rule.jobs).toEqual(['verify'])
  expect(withRequiredJobs(rule,[])).toEqual(rule)
  for(const invalid of [[''],['unit','unit'],['verify'],[' lint'],['x'.repeat(101)],
    Array.from({length:12},(_,i)=>String(i))]){
    expect(()=>withRequiredJobs(rule,invalid)).toThrow()
  }
  expect(()=>withRequiredJobs({payload:'signed'},['lint'])).toThrow()
  await expect(previewWorkflow(organization,withRequiredJobs(rule,Array.from({length:11},(_,i)=>String(i)))))
    .rejects.toThrow(/12 verification/)
})
