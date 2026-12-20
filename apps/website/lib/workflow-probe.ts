import {randomUUID} from 'node:crypto'
import {issueFeed} from './workflow-feed'
import {readVersion,recordGrant} from './admin-lifecycle/generated/operator/control-plane/workflow-registry'
import {dispatchRefresh} from './workflow-refresh'
import {prepareDraft} from './workflow-draft'

type Database=Parameters<typeof readVersion>[0]

// Run only inside an authorized operator action. Never return either bearer to the client.
export async function probeRevocation(db:Database,session:string,csrf:string,secret:string,repo:string,version:number) {
  const release=await readVersion(db,repo)
  if (!release?.published || release.version!==version) return null
  const digest=release.digest
  const {preview}=await prepareDraft(release.configuration)
  if (String(preview.repository)!==repo) return null
  const outstanding=new Set<string>()
  const statuses:number[]=[]
  const requestId=randomUUID()
  let verified=false
  let refresh:Awaited<ReturnType<typeof dispatchRefresh>>|undefined
  const scope=(id:string)=>({id,repo,version})
  async function issue(label:string) {
    const grant=issueFeed(secret,repo,version,digest,300)
    outstanding.add(grant.id)
    if (!await recordGrant(db,session,csrf,scope(grant.id),{label,expires:grant.expires})) throw Error('issue')
    return grant
  }
  async function revoke(id:string) {
    if (!await recordGrant(db,session,csrf,scope(id))) throw Error('revoke')
    outstanding.delete(id)
  }
  async function check(token:string,expected:200|403) {
    const response=await fetch('https://vectalon.in/api/workflows/published',{
      headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4000)
    })
    statuses.push(response.status)
    if (response.status!==expected) throw Error('unexpected response')
    if (expected===200) {
      const data=await response.json()
      if (data.repository!==repo || data.version!==version || data.policyDigest!==preview.policyDigest ||
          data.workflowDigest!==preview.workflowDigest || JSON.stringify(data.config)!==JSON.stringify(preview.config))
        throw Error('wrong release')
    }
  }
  try {
    const first=await issue('Revocation check A')
    const second=await issue('Revocation check B')
    await check(first.token,200)
    await check(second.token,200)
    await revoke(first.id)
    refresh=await dispatchRefresh(repo,requestId)
    await check(first.token,403)
    await check(second.token,200)
    await revoke(second.id)
    await check(second.token,403)
    verified=true
  } catch {
    // Keep the partial sequence visible. Never forward exception text or headers.
  } finally {
    for (const id of outstanding) {
      try { await revoke(id) } catch { /* Report unconfirmed cleanup below. */ }
    }
  }
  return {verified,statuses,refresh,requestId:refresh?requestId:undefined,remaining:[...outstanding]}
}
