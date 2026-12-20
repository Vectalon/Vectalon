import {createHash} from 'node:crypto'
import {operatorAuthorization} from '../lib/operator-host'
import {operatorDatabase} from '../lib/admin-lifecycle/generated/operator/control-plane/database'
import {getVersion,listHistory,listWorkflows,saveTransition} from '../app/admin/(protected)/workflows/actions'
import {prepareDraft} from '../lib/workflow-draft'

jest.mock('next/headers',()=>({headers:async()=>new Headers({origin:'https://vectalon.in'})}))
jest.mock('../lib/operator-host',()=>({
  operatorOrigin:()=> 'https://vectalon.in',operatorAuthorization:jest.fn(),operatorTokenHash:async()=> 'a'.repeat(64),operatorHash:()=> 'b'.repeat(64)
}))
jest.mock('../lib/admin-lifecycle/generated/operator/control-plane/database',()=>({operatorDatabase:jest.fn()}))
const auth=jest.mocked(operatorAuthorization)
const db=jest.mocked(operatorDatabase)
const csrf='c'.repeat(43)
const steps=['plan','approval','verification','handoff'].map(phase=>({phase,instruction:phase}))
const organization={version:1,revision:2,ownerId:7,organizationId:3,sourceRepositoryId:4,allowOwnerAuthor:false,
  ciPath:'.github/workflows/ci.yml',workflow:{version:1,name:'change',steps}}
const assignment={version:1,repositoryId:9,organizationId:3,sourceRepositoryId:4,minimumRevision:2,base:'main',workflowId:51,jobs:['verify']}
const configuration=JSON.stringify({organization,assignment})
const digest=createHash('sha256').update(configuration).digest('hex')
const input={repo:'9',expected:'0',reason:'Review draft',configuration,digest,action:'draft' as const}
beforeEach(()=>{jest.clearAllMocks()})

test('all operations require platform authority before registry access',async()=>{
  auth.mockResolvedValue({ok:false,code:'forbidden'})
  expect(await listWorkflows()).toBeNull()
  expect(await listHistory('9')).toBeNull()
  expect(await getVersion('9')).toBeNull()
  expect(await saveTransition(input,csrf)).toBe('forbidden')
  expect(auth.mock.calls.every(call=>call[0]==='operator:manage')).toBe(true)
  expect(db).not.toHaveBeenCalled()
})

test('draft submission binds repository, CSRF, digest and actor session',async()=>{
  auth.mockResolvedValue({ok:true,actor:{id:'github:1',permissions:['license:read']}})
  const query=jest.fn().mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[{result:'ok'}]})
  db.mockReturnValue({query} as unknown as ReturnType<typeof operatorDatabase>)
  expect(await saveTransition(input,'')).toBe('invalid')
  expect(await saveTransition({...input,repo:'8'},csrf)).toBe('invalid')
  expect(await saveTransition({...input,digest:'0'.repeat(64)},csrf)).toBe('invalid')
  expect(query).not.toHaveBeenCalled()
  expect(await saveTransition(input,csrf)).toBe('ok')
  expect(auth.mock.calls.at(-1)?.[1]?.headers.get('x-vectalon-csrf')).toBe(csrf)
  expect(query.mock.calls[1][1]).toEqual(['a'.repeat(64),'b'.repeat(64),'9','0','draft',digest,configuration,input.reason])
})

test('download is the exact MCP configuration and excludes operator metadata',async()=>{
  const {preview}=await prepareDraft(configuration)
  expect(preview.config.steps[2].checks).toEqual(['verify'])
  expect(preview.config.steps.some(step=>'local' in step)).toBe(false)
  expect(createHash('sha256').update(JSON.stringify(preview.config)).digest('hex')).toBe(preview.workflowDigest)
  await expect(prepareDraft(JSON.stringify({organization,assignment,privateKey:'x'}))).rejects.toThrow()
})
