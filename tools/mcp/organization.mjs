import { createHash, createPublicKey, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import Ajv from 'ajv'
import { get } from './github.mjs'

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const schema = name => JSON.parse(readFileSync(new URL(name + '-v1.schema.json', import.meta.url)))
const ajv = new Ajv({strict:true})
ajv.addSchema(schema('workflow'))
const validators = {organization:ajv.compile(schema('organization')),assignment:ajv.compile(schema('assignment'))}
const repository = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/
const sha = /^[a-f0-9]{40}$/
function requireFact(ok) {
  if (!ok) throw Error('Untrusted or incomplete organization evidence.')
}

export function target(args) {
  const [central, key, repo, number, revision] = args
  requireFact(args.length === 5 && [central,repo].every(name => repository.test(name) &&
    !['.','..'].includes(name.split('/')[1])) && /^[1-9][0-9]*$/.test(number) &&
    Number.isSafeInteger(Number(number)) && sha.test(revision))
  const publicKey = createPublicKey({key:Buffer.from(key,'base64'),format:'der',type:'spki'})
  requireFact(publicKey.asymmetricKeyType === 'ed25519')
  return {central, publicKey, repo, number:Number(number), revision}
}

export function decode(kind, file, publicKey) {
  requireFact(file.type === 'file' && file.encoding === 'base64' && file.content)
  const {payload, signature} = JSON.parse(Buffer.from(file.content,'base64').toString('utf8'))
  requireFact(typeof payload === 'string' && payload.length <= 128000 && typeof signature === 'string' &&
    verify(null, Buffer.from('vectalon/'+kind+'/v1:'+payload), publicKey, Buffer.from(signature,'base64')))
  const document = JSON.parse(Buffer.from(payload,'base64').toString('utf8'))
  requireFact(validators[kind](document))
  return document
}

async function resolve(scope, read) {
  const {central,repo,publicKey,number,revision} = scope
  const [source,policyFile,assignmentFile,pr] = await Promise.all([
    read(central),read(central+'/contents/.github/vectalon-policy.json?ref=main'),
    read(repo+'/contents/.github/vectalon-assignment.json?ref=main'), read(repo+'/pulls/'+number)
  ])
  const org = decode('organization',policyFile,publicKey)
  const rule = decode('assignment',assignmentFile,publicKey)
  requireFact(source.id === org.sourceRepositoryId && source.owner.id === org.organizationId &&
    source.full_name.toLowerCase() === central.toLowerCase() &&
    rule.organizationId === org.organizationId && rule.sourceRepositoryId === source.id &&
    rule.minimumRevision <= org.revision && pr.number === number && pr.base.repo.id === rule.repositoryId &&
    pr.base.repo.owner.id === org.organizationId && pr.base.repo.full_name.toLowerCase() === repo.toLowerCase() &&
    pr.base.ref === rule.base && sha.test(pr.base.sha) && pr.head.sha === revision &&
    pr.head.repo.id === rule.repositoryId && pr.state === 'open' && pr.draft === false && Number.isSafeInteger(pr.user.id))
  // The pull request snapshot can keep its original base after a main push.
  // Read the signed assignment's branch directly on both sides of evaluation.
  const ref = await read(repo+'/git/ref/heads/'+rule.base)
  requireFact(ref.ref === 'refs/heads/'+rule.base && ref.object?.type === 'commit' &&
    typeof ref.object.sha === 'string' && sha.test(ref.object.sha))
  const base = ref.object.sha
  const phases = org.workflow.steps.map(step=>step.phase)
  requireFact(phases.filter(p=>p==='approval').length===1 && phases.filter(p=>p==='verification').length===1 &&
    phases.indexOf('approval') < phases.indexOf('verification') && phases.at(-1)==='handoff')
  const config = structuredClone(org.workflow)
  // Insert guidance without replacing policy gates or accepting local evidence.
  config.steps.splice(phases.indexOf('approval'),0,...(rule.beforeApproval ?? []))
  config.steps.splice(config.steps.length-1,0,...(rule.beforeHandoff ?? []))
  requireFact(config.steps.length<=32)
  const verification = config.steps.find(step=>step.phase==='verification')
  verification.checks = [...new Set([...(verification.checks ?? []), ...rule.jobs])]
  const digest = hash([org,rule])
  const fingerprint = hash(['vectalon-approval/v1',digest,rule.repositoryId,number,revision,base,pr.user.id])
  return {org,rule,config,digest,fingerprint,author:pr.user.id,base,prBase:pr.base.sha}
}

async function approval(scope, state, read) {
  const {org,author,fingerprint} = state
  const command = '/vectalon approve '+scope.revision+' '+fingerprint
  const revoke = command.replace(' approve ',' revoke ')
  const required = {command,revoke}
  if (org.ownerId === author && !org.allowOwnerAuthor) return {status:'self-review-disabled'}
  const path = scope.repo+'/issues/'+scope.number+'/comments?per_page=100'
  const rows = await read(path)
  requireFact(Array.isArray(rows) && rows.length < 100)
  const decisions = rows.filter(row => row.user?.id === org.ownerId && row.user.type === 'User' &&
    typeof row.body === 'string' && /^\/vectalon (approve|revoke) /.test(row.body.trim()))
  const latest = decisions.at(-1)
  if (!latest) return {status:'missing', ...required}
  if (latest.performed_via_github_app || !Number.isSafeInteger(latest.id) ||
      !latest.created_at || latest.updated_at !== latest.created_at) return {status:'edited-or-delegated', ...required}
  const actor = latest.user
  requireFact(/^[a-zA-Z0-9-]+$/.test(actor.login))
  let permission
  try {
    permission = await read(scope.repo+'/collaborators/'+actor.login+'/permission')
  } catch {
    throw new PermissionUnavailable()
  }
  if (permission.user?.id !== org.ownerId || permission.permission !== 'admin') return {status:'unauthorized'}
  const status = latest.body.trim() === command ? 'approved' : latest.body.trim() === revoke ? 'revoked' : 'stale'
  return {status, actorId:actor.id, commentId:latest.id, ...required}
}

async function ci(scope, state, read) {
  const {repo,number,revision} = scope
  const {rule,org,config,base} = state
  const file = repo+'/contents/'+org.ciPath+'?ref='
  const [original,proposed,runs] = await Promise.all([
    read(file+base),read(file+revision),
    read(repo+'/actions/workflows/'+rule.workflowId+'/runs?event=pull_request&head_sha='+revision+'&per_page=100')
  ])
  if (!sha.test(original.sha) || original.type !== 'file' || proposed.type !== 'file' || original.sha !== proposed.sha) {
    return {status:'workflow-changed'}
  }
  requireFact(Array.isArray(runs.workflow_runs) && runs.workflow_runs.length === runs.total_count)
  const matching = runs.workflow_runs.filter(run => run.workflow_id === rule.workflowId &&
    run.event === 'pull_request' && run.path === org.ciPath && run.head_sha === revision &&
    run.repository?.id === rule.repositoryId && run.head_repository?.id === rule.repositoryId &&
    run.pull_requests?.some(pr => pr.number === number && pr.head?.sha === revision && pr.base?.ref === rule.base && pr.base?.sha === base))
  if (matching.length !== 1) return {status:matching.length ? 'ambiguous' : 'missing'}
  const run = matching[0]
  requireFact(Number.isSafeInteger(run.id) && Number.isSafeInteger(run.run_attempt))
  if (run.status !== 'completed') return {status:'pending',runId:run.id}
  const data = await read(repo+'/actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100')
  requireFact(Array.isArray(data.jobs) && data.jobs.length === data.total_count)
  const checks = config.steps.find(step=>step.phase==='verification').checks.map(name=>{
    const jobs = data.jobs.filter(job=>job.name === name)
    if (jobs.length !== 1) return {name,status:jobs.length ? 'ambiguous' : 'missing'}
    const job = jobs[0]
    if (job.run_id !== run.id || job.head_sha !== revision || job.run_attempt !== run.run_attempt ||
        job.status !== 'completed' || !Number.isSafeInteger(job.id)) return {name,status:'invalid'}
    const allowed = ['success','failure','cancelled','skipped','timed_out','neutral','action_required']
    return {name,id:job.id,status:allowed.includes(job.conclusion) ? job.conclusion : 'unknown'}
  })
  const latest = await read(repo+'/actions/runs/'+run.id)
  requireFact(latest.id === run.id && latest.head_sha === revision && latest.run_attempt === run.run_attempt &&
    latest.status === run.status && latest.conclusion === run.conclusion && latest.workflow_id === rule.workflowId)
  const passed = run.conclusion === 'success' && checks.every(check => check.status === 'success')
  return {status:passed ? 'passed' : 'blocked',runId:run.id,attempt:run.run_attempt,checks}
}

// Expose only fixed diagnostics. GitHub failures may contain private data.
export class PermissionUnavailable extends Error {
  constructor() {
    super('Cannot confirm current reviewer permissions. Restore GitHub access and recheck before handoff.')
  }
}

export class SharedHead extends Error {
  constructor() {
    super('Another open PR targeting this branch shares the commit. Resolve the duplicate and recheck before handoff.')
  }
}

export function gateDiagnostic(error, fallback) {
  if (error instanceof SharedHead) return new SharedHead().message
  if (error instanceof PermissionUnavailable) return new PermissionUnavailable().message
  return fallback
}

// GitHub commit statuses are shared by PRs with the same head SHA.
// Check every open PR targeting the protected branch before allowing success.
async function uniqueHead(scope, rule, read) {
  let matches = 0
  for (let page = 1; page <= 10; page++) {
    const rows = await read(scope.repo+'/pulls?state=open&base='+encodeURIComponent(rule.base)+'&per_page=50&page='+page)
    requireFact(Array.isArray(rows) && rows.length <= 50)
    for (const row of rows) {
      requireFact(sha.test(row.head?.sha) && Number.isSafeInteger(row.number) && row.number > 0)
      if (row.head.sha !== scope.revision) continue
      if (row.number !== scope.number) throw new SharedHead()
      matches++
      requireFact(matches === 1)
    }
    if (rows.length < 50) return requireFact(matches === 1)
  }
  throw Error('Incomplete open PR inventory.')
}

export async function managed(scope,read=get) {
  const state = await resolve(scope,read)
  const {org,config,digest,fingerprint} = state
  const policy = {revision:org.revision,digest,scope:fingerprint}
  async function evaluate() {
    const [owner,validation] = await Promise.all([approval(scope,state,read),ci(scope,state,read)])
    // A decision or admin grant may change while the CI requests are in flight.
    // A replacement approval must be evaluated from the beginning too.
    if (owner.status === 'approved' && validation.status === 'passed') {
      await uniqueHead(scope,state.rule,read)
      const current = await approval(scope,state,read)
      requireFact(current.status === 'approved' && current.commentId === owner.commentId)
    }
    const final = await resolve(scope,read)
    requireFact(final.fingerprint === fingerprint)
    return {
      mode:'managed',repo:scope.repo,number:scope.number,revision:scope.revision,policy,
      base:state.base,prBase:state.prBase,
      approval:owner,ci:validation,passed:owner.status==='approved' && validation.status==='passed'
    }
  }
  return {repositoryId:state.rule.repositoryId, config, digest:hash(config), policy, evaluate}
}

export function accessible(config, report, position) {
  const gate = report.approval.status !== 'approved' ? 'approval' : report.ci.status !== 'passed' ? 'verification' : null
  return !gate || position <= config.steps.findIndex(step=>step.phase===gate)+1
}
