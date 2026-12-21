'use server'

import { headers } from 'next/headers'
import { probeRevocation } from '../../../../lib/workflow-probe'
import { dispatchRefresh,recentRefreshes } from '../../../../lib/workflow-refresh'
import { issueFeed } from '../../../../lib/workflow-feed'
import { operatorChallengeSecret,operatorAuthorization,operatorOrigin,operatorHash,operatorTokenHash } from '../../../../lib/operator-host'
import { operatorDatabase } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/database'
import { listGrants,recordGrant,history,readVersion,registryIndex,transition,type Transition } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry'
import { prepareDraft } from '../../../../lib/workflow-draft'

async function authorize() {
  const result=await operatorAuthorization('operator:manage')
  if (!result.ok) throw Error('denied')
}

export async function listWorkflows() {
  try {
    await authorize()
    return await registryIndex(operatorDatabase())
  } catch { return null }
}

export async function listHistory(repo:string,before?:string) {
  try {
    await authorize()
    return await history(operatorDatabase(),repo,before)
  } catch { return null }
}

export async function getVersion(repo:string,version?:number) {
  try {
    await authorize()
    const row=await readVersion(operatorDatabase(),repo,version)
    if (!row) return null
    const {preview}=await prepareDraft(row.configuration)
    if (String(preview.repository)!==repo) return null
    return {...row,preview}
  } catch { return null }
}

export async function saveTransition(input:Transition,csrf:string) {
  try {
    if (!input || typeof input.reason!=='string' || typeof csrf!=='string' || !/^[A-Za-z0-9_-]{43}$/.test(csrf)) return 'invalid'
    const origin=(await headers()).get('origin')??''
    const request=new Request(operatorOrigin(),{headers:{origin,'x-vectalon-csrf':csrf}})
    const access=await operatorAuthorization('operator:manage',request,input.reason.trim())
    if (!access.ok) return access.code
    const token=await operatorTokenHash()
    if (!token) return 'unauthorized'
    if (input.action==='draft') {
      if (typeof input.configuration!=='string') return 'invalid'
      const {preview,configuration}=await prepareDraft(input.configuration)
      if (String(preview.repository)!==input.repo || configuration!==input.configuration) return 'invalid'
    } else if (input.action==='publish') {
      const latest=(await history(operatorDatabase(),input.repo)).events[0]
      if (!latest || latest.id!==input.expected) return 'conflict'
      const row=await readVersion(operatorDatabase(),input.repo,latest.version)
      if (!row || row.digest!==input.digest) return 'conflict'
      const {preview}=await prepareDraft(row.configuration)
      if (String(preview.repository)!==input.repo) return 'invalid'
    }
    const result=await transition(operatorDatabase(),token,operatorHash(csrf),input)
    if (result==='ok' && input.action==='publish') return 'published-'+await dispatchRefresh(input.repo)
    return result
  } catch { return 'unavailable' }
}

async function accessMutation(csrf:string,reason:string) {
  if (typeof csrf!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(csrf)) throw Error('invalid')
  const origin=(await headers()).get('origin')??''
  const request=new Request(operatorOrigin(),{headers:{origin,'x-vectalon-csrf':csrf}})
  const access=await operatorAuthorization('operator:manage',request,reason)
  const token=access.ok && await operatorTokenHash()
  if (!token) throw Error('denied')
  return token
}

export async function grantWorkflowRead(repo:string,version:number,label:string,csrf:string) {
  try {
    const token=await accessMutation(csrf,'Issue published workflow read token')
    const db=operatorDatabase()
    const row=await readVersion(db,repo)
    if (!row?.published || row.version!==version) return null
    const grant=issueFeed(operatorChallengeSecret(),repo,version,row.digest)
    const ok=await recordGrant(db,token,operatorHash(csrf),{repo,version,id:grant.id},{label,expires:grant.expires})
    return ok?grant:null
  } catch { return null }
}

export async function workflowTokens(repo:string,version:number) {
  try {
    await authorize()
    return await listGrants(operatorDatabase(),repo,version)
  } catch { return null }
}

export async function revokeWorkflowRead(repo:string,version:number,id:string,csrf:string) {
  try {
    const token=await accessMutation(csrf,'Revoke published workflow read token')
    if (!await recordGrant(operatorDatabase(),token,operatorHash(csrf),{repo,version,id})) return null
    return await dispatchRefresh(repo)
  } catch { return null }
}

export async function retryRefresh(repo:string,csrf:string) {
  try {
    await accessMutation(csrf,'Refresh workflow decisions')
    if (!(await readVersion(operatorDatabase(),repo))?.published) return null
    return await dispatchRefresh(repo)
  } catch { return null }
}

export async function checkRevocation(repo:string,version:number,csrf:string) {
  try {
    if (operatorOrigin()!=='https://vectalon.in' || process.env.VERCEL_ENV!=='production') return null
    const token=await accessMutation(csrf,'Verify two disposable workflow grants')
    return await probeRevocation(operatorDatabase(),token,operatorHash(csrf),operatorChallengeSecret(),repo,version)
  } catch { return null }
}

export async function refreshHistory(repo:string) {
  try {
    await authorize()
    if (typeof repo!=='string') return null
    return await recentRefreshes(repo)
  } catch { return null }
}
