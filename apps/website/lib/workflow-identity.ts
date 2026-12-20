import {enrolled} from './workflow-repositories'

const issuer='https://token.actions.githubusercontent.com'
const audience='https://vectalon.in/api/workflows/published'
const main='refs/heads/main'
let keys:ReturnType<typeof import('jose').createRemoteJWKSet>|undefined

// A reusable job must be both the signed gate and called by an approved main workflow.
export function repositoryForJob(claims:Record<string,unknown>) {
  const id=claims.repository_id
  if (typeof id!=='string' || !Object.hasOwn(enrolled,id) || claims.repository_owner_id!=='311296051' ||
      claims.repository!==enrolled[id] || claims.ref!==main || claims.aud!==audience) return null
  const prefix=enrolled[id]+'/.github/workflows/vectalon-'
  const gate=prefix+'gate.yml@'+main
  const event=claims.event_name
  if (claims.job_workflow_ref!==undefined && claims.job_workflow_ref!==gate) return null
  if (claims.workflow_ref===gate &&
      (event==='issue_comment'||event==='workflow_run'||event==='workflow_dispatch')) return id
  if (claims.job_workflow_ref!==gate) return null
  if (claims.workflow_ref===prefix+'refresh.yml@'+main &&
      (event==='schedule'||event==='push'||event==='workflow_dispatch')) return id
  if (claims.workflow_ref===prefix+'recover.yml@'+main && event==='pull_request_target') return id
  return null
}

export async function verifyJob(header:string) {
  if (header.length>16384 || !/^GitHubActions [\w-]+\.[\w-]+\.[\w-]+$/.test(header)) return null
  try {
    const {createRemoteJWKSet,jwtVerify}=await import('jose')
    keys??=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks'),{timeoutDuration:5000})
    const {payload}=await jwtVerify(header.slice('GitHubActions '.length),keys,{
      issuer,audience,algorithms:['RS256'],requiredClaims:['exp','iat','nbf','sub','run_id'],
      maxTokenAge:300,clockTolerance:5
    })
    return repositoryForJob(payload)
  } catch { return null }
}
