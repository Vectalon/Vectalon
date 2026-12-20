import { issueFeed,verifyFeed } from '../lib/workflow-feed'

test('read grants bind release, repository, expiration and server secret',()=>{
  const digest='a'.repeat(64)
  const secret='s'.repeat(32)
  const {token,expires,id}=issueFeed(secret,'9',7,digest)
  expect(issueFeed(secret,'9',7,digest).id).not.toBe(id)
  const authorization='Bearer '+token
  expect(verifyFeed(secret,authorization)).toEqual({id,repo:'9',version:7,digest})
  for (const input of [null,token,authorization.replace('9.7','8.7'),authorization.replace('9.7','9.8'),
    authorization.replace(digest,'b'.repeat(64)),authorization+'x']) expect(verifyFeed(secret,input)).toBeNull()
  expect(verifyFeed(secret+'x',authorization)).toBeNull()
  const clock=jest.spyOn(Date,'now').mockReturnValue(expires*1000)
  try { expect(verifyFeed(secret,authorization)).toBeNull() } finally { clock.mockRestore() }
})
