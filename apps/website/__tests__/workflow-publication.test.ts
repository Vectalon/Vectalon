/** @jest-environment node */
import { saveTransition } from '../app/admin/(protected)/workflows/actions'
import { dispatchRefresh } from '../lib/workflow-refresh'
import { transition } from '../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry'
jest.mock('next/headers',()=>({headers:async()=>new Headers({origin:'https://vectalon.in'})}))
jest.mock('../lib/operator-host',()=>({
  operatorOrigin:()=> 'https://vectalon.in',operatorAuthorization:async()=>({ok:true}),
  operatorTokenHash:async()=> 'session',operatorHash:()=> 'csrf'
}))
jest.mock('../lib/admin-lifecycle/generated/operator/control-plane/database',()=>({operatorDatabase:()=>({})}))
jest.mock('../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry',()=>({
  history:async()=>({events:[{id:'7',version:1}]}),
  readVersion:async()=>({digest:'digest',configuration:'draft'}),
  transition:jest.fn()
}))
jest.mock('../lib/workflow-draft',()=>({prepareDraft:async()=>({preview:{repository:17}})}))
jest.mock('../lib/workflow-refresh',()=>({dispatchRefresh:jest.fn()}))

test('only committed publication requests a refresh and delivery failure preserves publication',async()=>{
  const input={repo:'17',action:'publish' as const,reason:'Reviewed change',expected:'7',digest:'digest'}
  const csrf='a'.repeat(43)
  const commit=jest.mocked(transition)
  commit.mockResolvedValueOnce('ok').mockResolvedValueOnce('conflict')
  expect(await saveTransition({...input,action:'approve'},csrf)).toBe('ok')
  expect(await saveTransition(input,csrf)).toBe('conflict')
  expect(dispatchRefresh).not.toHaveBeenCalled()
  commit.mockResolvedValue('ok')
  jest.mocked(dispatchRefresh).mockResolvedValueOnce('failed').mockResolvedValueOnce('requested')
  expect(await saveTransition(input,csrf)).toBe('published-failed')
  expect(dispatchRefresh).toHaveBeenCalledWith('17')
  expect(await saveTransition(input,csrf)).toBe('published-requested')
})
