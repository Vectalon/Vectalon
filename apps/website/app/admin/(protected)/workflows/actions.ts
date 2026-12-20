'use server'

import { headers } from 'next/headers'
import { issueFeed } from '../../../../lib/workflow-feed'
import { operatorChallengeSecret,operatorAuthorization,operatorOrigin,operatorHash,operatorTokenHash } from '../../../../lib/operator-host'
import { operatorDatabase } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/database'
import { history,readVersion,registryIndex,transition,type Transition } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry'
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
    return await transition(operatorDatabase(),token,operatorHash(csrf),input)
  } catch { return 'unavailable' }
}

export async function grantWorkflowRead(repo:string,version:number,csrf:string) {
  try {
    if (typeof csrf!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(csrf)) return null
    const origin=(await headers()).get('origin')??''
    const request=new Request(operatorOrigin(),{headers:{origin,'x-vectalon-csrf':csrf}})
    const access=await operatorAuthorization('operator:manage',request,'Issue published workflow read token')
    if (!access.ok) return null
    const row=await readVersion(operatorDatabase(),repo)
    if (!row?.published || row.version!==version) return null
    return issueFeed(operatorChallengeSecret(),repo,version,row.digest)
  } catch { return null }
}
