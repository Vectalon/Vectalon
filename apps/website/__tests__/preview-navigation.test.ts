import { NAV } from '../lib/nav'
import { GET } from '../app/api/v1/checkout/route'

test('the workflow preview never links to previous checkout, signup or package routes', () => {
  expect(NAV.map(item => item.href)).toEqual(['/demo','/docs','/pricing','/benchmarks'])
})

test('retired checkout never redirects to a previous product', async () => {
  const response = GET()
  expect(response.status).toBe(410)
  expect(response.headers.get('location')).toBeNull()
  expect(await response.json()).toEqual({ok:false, code:'checkout-retired', licensing:'/pricing'})
})
