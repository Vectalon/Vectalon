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
