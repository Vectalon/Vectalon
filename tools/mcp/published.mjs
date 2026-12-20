import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import Ajv from 'ajv'

const validate = new Ajv({ownProperties:true}).compile(JSON.parse(
  readFileSync(new URL('./workflow-v1.schema.json',import.meta.url))))
const endpoint = 'https://vectalon.in/api/workflows/published'

function requireRelease(ok) {
  if (!ok) throw Error('Published workflow unavailable or inconsistent.')
}

export async function published(repository, control, request=fetch, token=process.env.VECTALON_WORKFLOW_TOKEN) {
  requireRelease(/^[1-9]\d{0,15}$/.test(repository) && typeof token==='string' && /^[\w.-]{1,256}$/.test(token))
  async function load() {
    const response = await request(endpoint,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+token}})
    requireRelease(response.status===200)
    const chunks=[]
    let size=0
    for await (const chunk of response.body) {
      size+=chunk.length
      requireRelease(size<=68000)
      chunks.push(chunk)
    }
    const {repository:id,version,revision,policyDigest,workflowDigest,config}=JSON.parse(Buffer.concat(chunks))
    const data=JSON.stringify(config)
    requireRelease(id===repository && Number.isSafeInteger(version) && version>0 &&
      Number.isSafeInteger(revision) && revision>0 && typeof policyDigest==='string' &&
      /^[a-f0-9]{64}$/.test(policyDigest) && validate(config) && Buffer.byteLength(data)<=65536 &&
      createHash('sha256').update(data).digest('hex')===workflowDigest)
    if (control) requireRelease(String(control.repositoryId)===repository && control.digest===workflowDigest &&
      control.policy.revision===revision && control.policy.digest===policyDigest)
    return {config,digest:workflowDigest,policy:{repository,version,revision,digest:policyDigest}}
  }
  const release=await load()
  async function refresh() {
    const current=await load()
    requireRelease(current.digest===release.digest && JSON.stringify(current.policy)===JSON.stringify(release.policy))
  }
  return {...release,refresh}
}
