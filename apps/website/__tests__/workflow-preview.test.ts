import { previewWorkflow } from '../lib/workflow-preview'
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
