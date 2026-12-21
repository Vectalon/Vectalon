/** @jest-environment node */
import {dispatchRefresh} from '../lib/workflow-refresh'

test('dispatch only to an enrolled repository with matching GitHub ID, on main',async()=>{
  const previous=process.env.VECTALON_REFRESH_TOKEN
  const request=jest.spyOn(globalThis,'fetch').mockRejectedValue(Error('unexpected request'))
  try {
    const repo='1326240923'
    delete process.env.VECTALON_REFRESH_TOKEN
    expect(await dispatchRefresh(repo)).toBe('unconfigured')
    process.env.VECTALON_REFRESH_TOKEN='fixture'
    expect(await dispatchRefresh('999')).toBe('unconfigured')
    expect(request).not.toHaveBeenCalled()
    request.mockResolvedValueOnce(Response.json({id:1}))
    expect(await dispatchRefresh(repo)).toBe('failed')
    expect(request).toHaveBeenCalledTimes(1)
    request.mockResolvedValueOnce(Response.json({id:Number(repo)})).mockResolvedValueOnce(new Response(null,{status:204}))
    expect(await dispatchRefresh(repo,'trace')).toBe('requested')
    expect(request).toHaveBeenLastCalledWith('https://api.github.com/repos/Vectalon/core/actions/workflows/vectalon-refresh.yml/dispatches',
      expect.objectContaining({redirect:'error',method:'POST',body:JSON.stringify({ref:'main',inputs:{publication:true,request_id:'trace'}})}))
    request.mockResolvedValueOnce(Response.json({id:Number(repo)})).mockResolvedValueOnce(new Response(null,{status:403}))
    expect(await dispatchRefresh(repo)).toBe('failed')
    expect(await dispatchRefresh(repo)).toBe('failed')
  } finally {
    if (previous===undefined) delete process.env.VECTALON_REFRESH_TOKEN
    else process.env.VECTALON_REFRESH_TOKEN=previous
    request.mockRestore()
  }
})

import {recentRefreshes} from '../lib/workflow-refresh'

test('separate job outcomes, incomplete attempts and skipped refreshes without leaking credentials',async()=>{
  const previous=process.env.VECTALON_REFRESH_TOKEN
  const request=jest.spyOn(globalThis,'fetch').mockRejectedValue(Error('unexpected request'))
  const repo='1326240923'
  const run={id:101,repository:{id:Number(repo)},head_branch:'main',path:'.github/workflows/vectalon-refresh.yml',
    created_at:'2026-12-20T15:00:00Z',run_attempt:2,event:'push',status:'completed',conclusion:'failure'}
  const job={run_id:101,run_attempt:2,status:'completed',name:'refresh (22) / evaluate',conclusion:'failure'}
  const jobs=[job,{...job,name:'refresh (22) / publish',conclusion:'success'}]
  const read=async(rows:typeof jobs,count=rows.length)=>{
    request.mockResolvedValueOnce(Response.json({workflow_runs:[run]}))
      .mockResolvedValueOnce(Response.json({total_count:count,jobs:rows}))
    return (await recentRefreshes(repo))?.[0]
  }
  try {
    process.env.VECTALON_REFRESH_TOKEN='private-fixture'
    expect(await recentRefreshes('unexpected')).toBeNull()
    expect(request).not.toHaveBeenCalled()
    const result=await read(jobs)
    expect(result?.decisions).toEqual([{pr:'22',evaluate:'failure',publish:'success'}])
    expect(JSON.stringify(result)).not.toContain('private-fixture')
    expect(request).toHaveBeenLastCalledWith('https://api.github.com/repos/Vectalon/core/actions/runs/101/attempts/2/jobs?per_page=100',expect.objectContaining({redirect:'error'}))
    expect((await read([job,job]))?.decisions).toBeNull()
    expect((await read([job],2))?.decisions).toBeNull()
    expect((await read([{...job,run_attempt:1}]))?.decisions).toBeNull()
    expect((await read([{...job,name:'refresh',conclusion:'skipped'}]))?.skipped).toBe(true)
    request.mockResolvedValueOnce(Response.json({workflow_runs:[{...run,repository:{id:42}}]}))
    expect(await recentRefreshes(repo)).toBeNull()
  } finally {
    if (previous===undefined) delete process.env.VECTALON_REFRESH_TOKEN
    else process.env.VECTALON_REFRESH_TOKEN=previous
    request.mockRestore()
  }
})
