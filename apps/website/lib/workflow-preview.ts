import Ajv from 'ajv'
import workflow from '../../../tools/mcp/workflow-v1.schema.json'
import policy from '../../../tools/mcp/organization-v1.schema.json'
import assignment from '../../../tools/mcp/assignment-v1.schema.json'

type Step = { phase:string; instruction:string; checks?:string[] }
type Organization = {
  organizationId:number; sourceRepositoryId:number; revision:number
  workflow:{name:string; steps:Step[]}
}
type Assignment = {
  organizationId:number; sourceRepositoryId:number; minimumRevision:number
  repositoryId:number; base:string; workflowId:number; jobs:string[]
  beforeApproval?:Step[]; beforeHandoff?:Step[]
}
const ajv = new Ajv({strict:true,ownProperties:true})
ajv.addSchema(workflow)
const validPolicy = ajv.compile<Organization>(policy)
const validAssignment = ajv.compile<Assignment>(assignment)

// Keep imported requirements intact. Selecting a check only adds the exact
// GitHub job name to the unsigned assignment. No CI result is inferred.
export function withRequiredJobs(rule:unknown, selected:string[]) {
  if (!validAssignment(rule)) throw Error('Choose an unsigned repository assignment v1.')
  const jobs=[...rule.jobs]
  for(const name of selected) {
    if(!name.trim() || name.trim()!==name || name.length>100)
      throw Error('Enter each exact CI job name without leading or trailing spaces (1–100 characters).')
    if(jobs.includes(name)) throw Error('Each extra job must be unique and absent from the imported assignment.')
    jobs.push(name)
  }
  if(jobs.length>12) throw Error('An assignment can require at most 12 CI jobs.')
  return {...rule,jobs}
}

async function digest(value:unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  const hash = await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
}

export async function previewWorkflow(org:unknown, rule:unknown) {
  if (!validPolicy(org)) throw Error('Choose an unsigned organization v1 policy.')
  if (!validAssignment(rule)) throw Error('Choose an unsigned repository assignment v1.')
  if (org.organizationId!==rule.organizationId || org.sourceRepositoryId!==rule.sourceRepositoryId)
    throw Error('The assignment and policy belong to different organizations or sources.')
  if (org.revision<rule.minimumRevision) throw Error('The policy is older than the repository minimum.')
  const config=structuredClone(org.workflow)
  const steps=config.steps
  const approvals=steps.filter(s=>s.phase==='approval')
  const checks=steps.filter(s=>s.phase==='verification')
  if (approvals.length!==1 || checks.length!==1 || steps.indexOf(approvals[0])>=steps.indexOf(checks[0]) ||
      steps.at(-1)?.phase!=='handoff') throw Error('Require one approval before verification and finish with handoff.')
  steps.splice(steps.indexOf(approvals[0]),0,...(rule.beforeApproval ?? []))
  steps.splice(steps.length-1,0,...(rule.beforeHandoff ?? []))
  if (steps.length>32) throw Error('The combined workflow exceeds 32 steps.')
  checks[0].checks=[...new Set([...(checks[0].checks ?? []),...rule.jobs])]
  const additions=new Set([...(rule.beforeApproval ?? []),...(rule.beforeHandoff ?? [])])
  if (checks[0].checks.length>12 || new TextEncoder().encode(JSON.stringify(config)).length>65536)
    throw Error('The combined workflow exceeds MCP limits of 12 verification checks or 64 KiB.')
  return {config,revision:org.revision,repository:rule.repositoryId,base:rule.base,workflowId:rule.workflowId,
    policyDigest:await digest([org,rule]),workflowDigest:await digest(config),name:config.name,
    steps:steps.map(s=>({...s,local:additions.has(s)}))}
}
