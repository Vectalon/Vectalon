import { NextRequest } from 'next/server'
import { randomBytes } from 'node:crypto'
import { startOperatorGitHub } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/github-device'
import { openOperatorChallenge,sealOperatorChallenge } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/browser-challenge'
import { operatorOrigin, operatorChallengeSecret, operatorJson, operatorLoginBudget, OPERATOR_CHALLENGE_COOKIE } from '../../../../lib/operator-host'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const origin = operatorOrigin()
    if (request.headers.get('origin') !== origin) return operatorJson({ ok: false, error: 'csrf-invalid' }, 403)
    const secret = operatorChallengeSecret()
    if (request.headers.get('x-vectalon-resume')==='1') {
      const sealed=new NextRequest(request.url,{headers:request.headers}).cookies.get(OPERATOR_CHALLENGE_COOKIE)?.value
      const now=Date.now()
      const current=sealed && openOperatorChallenge(sealed,secret,origin,now)
      if (!current) return operatorJson({ok:false},410)
      const userCode='userCode' in current && typeof current.userCode==='string' &&
        /^[A-Z0-9-]{4,32}$/.test(current.userCode)?current.userCode:null
      return operatorJson({ok:true,userCode,interval:current.interval,expiresIn:Math.ceil((current.expiresAt-now)/1000)})
    }
    const budget=await operatorLoginBudget(request,'start')
    if (!budget.allowed) { const response=operatorJson({ ok:false,error:'rate-limited' },429);response.headers.set('retry-after',String(budget.retryAfterSeconds));return response }
    const challenge = await startOperatorGitHub(process.env.GITHUB_OAUTH_CLIENT_ID ?? '')
    const now = Date.now()
    const browserChallenge = { userCode:challenge.userCode,deviceCode: challenge.deviceCode, nonce: randomBytes(32).toString('base64url'), origin, createdAt: now, expiresAt: now + challenge.expiresIn * 1000, interval: challenge.interval }
    const sealed=sealOperatorChallenge(browserChallenge,secret)
    const response = operatorJson({ ok: true, userCode: challenge.userCode, verificationUri: challenge.verificationUri, expiresIn: challenge.expiresIn, interval: challenge.interval })
    response.cookies.set(OPERATOR_CHALLENGE_COOKIE, sealed, { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/admin', maxAge: challenge.expiresIn })
    return response
  } catch { return operatorJson({ ok: false, error: 'operator-login-unavailable' }, 503) }
}
