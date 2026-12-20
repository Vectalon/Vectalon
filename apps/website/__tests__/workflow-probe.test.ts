/** @jest-environment node */
import {probeRevocation} from '../lib/workflow-probe'
import {verifyFeed} from '../lib/workflow-feed'
import {recordGrant} from '../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry'
import {dispatchRefresh} from '../lib/workflow-refresh'

jest.mock('../lib/workflow-refresh',()=>({dispatchRefresh:jest.fn(async()=> 'requested')}))
jest.mock('../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry',()=>({
  readVersion:async()=>({published:true,version:2,digest:'a'.repeat(64)}),recordGrant:jest.fn()
}))
jest.mock('../lib/workflow-draft',()=>({prepareDraft:async()=>({preview:{
  repository:9,config:{name:'review'},workflowDigest:'flow',policyDigest:'policy'
}})}))

test('a live check isolates both grants, reports partial failures and never exposes credentials',async()=>{
  const db={query:jest.fn()}
  const secret='s'.repeat(32)
  const active=new Set<string>()
  const run=()=>probeRevocation(db,'session','csrf',secret,'9',2)
  jest.mocked(recordGrant).mockImplementation(async(_,session,csrf,scope,issue)=>{
    expect([session,csrf]).toEqual(['session','csrf'])
    if (!issue) return active.delete(scope.id)
    expect(issue.expires).toBeLessThanOrEqual(Math.floor(Date.now()/1000)+300)
    active.add(scope.id)
    return true
  })
  const request=jest.spyOn(globalThis,'fetch').mockImplementation(async(url,options)=>{
    expect(url).toBe('https://vectalon.in/api/workflows/published')
    expect(options?.redirect).toBe('error')
    const grant=verifyFeed(secret,new Headers(options?.headers).get('authorization'))
    if (!grant) return new Response(null,{status:401})
    if (!active.has(grant.id)) return new Response(null,{status:403})
    return Response.json({repository:'9',version:2,config:{name:'review'},workflowDigest:'flow',policyDigest:'policy'})
  })
  try {
    expect(await run()).toEqual({verified:true,statuses:[200,200,403,200,403],refresh:'requested',requestId:expect.any(String),remaining:[]})
    expect(dispatchRefresh).toHaveBeenCalledWith('9',expect.stringMatching(/^[a-f0-9-]{36}$/))
    expect(active.size).toBe(0)
    request.mockRejectedValueOnce(Error('sensitive'))
    expect(await run()).toEqual({verified:false,statuses:[],remaining:[]})
    expect(active.size).toBe(0)
    request.mockResolvedValueOnce(Response.json({repository:'10'}))
    expect((await run())?.verified).toBe(false)
    expect(active.size).toBe(0)
    expect(dispatchRefresh).toHaveBeenCalledTimes(1)
  } finally { request.mockRestore() }
})
