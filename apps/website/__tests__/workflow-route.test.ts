/** @jest-environment node */
import { GET } from '../app/api/workflows/published/route'
import { issueFeed } from '../lib/workflow-feed'
import { createHash } from 'node:crypto'

const mockQuery=jest.fn()
jest.mock('../lib/operator-host',()=>({operatorChallengeSecret:()=> 's'.repeat(32)}))
jest.mock('../lib/admin-lifecycle/generated/operator/control-plane/database',()=>({operatorDatabase:()=>({query:mockQuery})}))

test('only the active publication is delivered and internal fields stay private',async()=>{
  const steps=['plan','approval','verification','handoff'].map(phase=>({phase,instruction:phase}))
  const organization={version:1,revision:2,ownerId:7,organizationId:3,sourceRepositoryId:4,allowOwnerAuthor:false,
    ciPath:'.github/workflows/ci.yml',workflow:{version:1,name:'change',steps}}
  const assignment={version:1,repositoryId:9,organizationId:3,sourceRepositoryId:4,minimumRevision:2,base:'main',
    workflowId:51,jobs:['verify']}
  const configuration=JSON.stringify({organization,assignment})
  const digest=createHash('sha256').update(configuration).digest('hex')
  const row={version:4,published:true,configuration,digest}
  const {token}=issueFeed('s'.repeat(32),'9',4,digest)
  const call=(authorization='Bearer '+token)=>GET(new Request('https://vectalon.in/api/workflows/published',{headers:{authorization}}))
  expect((await call('')).status).toBe(401)
  expect(mockQuery).not.toHaveBeenCalled()
  for (const other of [[],[{...row,published:false}],[{...row,version:5}]]) {
    mockQuery.mockResolvedValueOnce({rows:other})
    expect((await call()).status).toBe(403)
  }
  mockQuery.mockResolvedValueOnce({rows:[row]}).mockResolvedValueOnce({rows:[]})
  expect((await call()).status).toBe(403)
  mockQuery.mockResolvedValueOnce({rows:[row]}).mockResolvedValueOnce({rows:[{}]})
  const result=await call()
  expect(result.status).toBe(200)
  expect(result.headers.get('cache-control')).toContain('no-store')
  const data=await result.json()
  expect(Object.keys(data).sort()).toEqual(['config','policyDigest','repository','revision','version','workflowDigest'])
  expect(data.config.steps[2].checks).toEqual(['verify'])
})
