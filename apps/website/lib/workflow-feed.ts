import { createHmac,timingSafeEqual } from 'node:crypto'

const lifetime=7*86400
function mac(secret:string,claims:string) {
  return createHmac('sha256',secret).update('vectalon/workflow-read/v1:'+claims).digest('base64url')
}

export function issueFeed(secret:string,repo:string,version:number,digest:string) {
  const expires=Math.floor(Date.now()/1000)+lifetime
  const claims=[repo,version,digest,expires].join('.')
  return {token:claims+'.'+mac(secret,claims),expires}
}

export function verifyFeed(secret:string,authorization:string|null) {
  const parts=/^Bearer (([1-9]\d{0,15})\.([1-9]\d{0,9})\.([a-f0-9]{64})\.(\d{10}))\.([\w-]{43})$/.exec(authorization??'')
  if (!parts) return null
  const [,claims,repo,version,digest,expiration,signature]=parts
  const now=Math.floor(Date.now()/1000)
  if (+expiration<=now || +expiration>now+lifetime ||
      !timingSafeEqual(Buffer.from(signature),Buffer.from(mac(secret,claims)))) return null
  return {repo,version:+version,digest}
}
