// Optional, launcher-scoped GitHub.com reads. No agent-supplied URLs or credentials.
export const evidenceTool = {
  name: 'workflow_evidence',
  description: 'Read advisory check and review evidence for the one configured GitHub PR and exact pinned commit. Does not approve, merge, or move a bookmark.',
  inputSchema: {type:'object', properties:{}, additionalProperties:false},
  annotations: {readOnlyHint:true, openWorldHint:true}
}

function positive(value) {
  return /^[1-9][0-9]*$/.test(value) && Number.isSafeInteger(Number(value))
}

export function githubScope(args, config) {
  const [repo, number, sha, source, owner] = args
  const labels = [...new Set(config.steps.flatMap(step => step.phase === 'verification' ? step.checks ?? [] : []))]
  if (args.length !== 5 || !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/.test(repo) ||
      ['.', '..'].includes(repo.split('/')[1]) || !positive(number) || !/^[0-9a-f]{40}$/.test(sha) ||
      !positive(source) || !positive(owner) || !labels.length) throw Error('Invalid evidence scope.')
  return {repo, number:Number(number), sha, app:Number(source), reviewer:Number(owner), labels}
}

export async function get(path) {
  const headers = {Accept:'application/vnd.github+json', 'User-Agent':'Vectalon-Workflow-Preview'}
  if (process.env.VECTALON_GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.VECTALON_GITHUB_TOKEN
  const response = await fetch('https://api.github.com/repos/' + path, {
    headers, redirect:'error', signal:AbortSignal.timeout(12000),
  })
  if (!response.ok) throw Error('GitHub unavailable.')
  const chunks = []
  let total = 0
  for await (const chunk of response.body) {
    total += chunk.length
    if (total > 4194304) throw Error('Response too large.')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function check(label, runs, scope) {
  const named = runs.filter(run => run.name === label)
  const trusted = named.filter(run => run.app?.id === scope.app)
  if (!trusted.length) return {label, status:named.length ? 'other-source' : 'missing'}
  if (trusted.length !== 1) return {label, status:'ambiguous'}
  const run = trusted[0]
  if (run.head_sha !== scope.sha) return {label, status:'stale'}
  const result = {label, id:run.id}
  if (run.status !== 'completed') return {...result, status:'pending'}
  const known = ['success','failure','skipped','cancelled','timed_out','action_required','neutral','stale','startup_failure']
  return {...result, status:known.includes(run.conclusion) ? run.conclusion : 'unknown'}
}

function review(rows, scope, author) {
  if (author === scope.reviewer) return {status:'self-review'}
  const decisions = rows.filter(r => r.user?.id === scope.reviewer &&
    r.user.type === 'User' && ['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(r.state))
  const last = decisions.at(-1)
  if (!last) return {status:'missing'}
  if (last.commit_id !== scope.sha) return {status:'stale', id:last.id}
  return {status:last.state.toLowerCase(), id:last.id}
}

export async function inspect(scope, read = get) {
  const {repo, number, sha, app, reviewer, labels} = scope
  const path = repo + '/pulls/' + number
  const report = {mode:'advisory', repo, number, revision:sha, app, reviewer}
  const current = pr => pr.number === number && pr.base?.repo?.full_name?.toLowerCase() === repo.toLowerCase() &&
    pr.head?.sha === sha && pr.state === 'open' && pr.draft === false && Number.isSafeInteger(pr.user?.id)
  const before = await read(path)
  if (!current(before)) return {...report, status:'stale-or-ineligible'}
  const [checks, reviews] = await Promise.all([
    read(repo + '/commits/' + sha + '/check-runs?filter=all&per_page=100'),
    read(path + '/reviews?per_page=100'),
  ])
  if (!Array.isArray(checks.check_runs) || checks.total_count !== checks.check_runs.length ||
      !Array.isArray(reviews) || reviews.length >= 100) return {...report, status:'incomplete'}
  const after = await read(path)
  if (!current(after) || before.user.id !== after.user.id || before.base.ref !== after.base.ref) {
    return {...report, status:'changed-during-read'}
  }
  return {
    ...report, status:'observed', observedAt:new Date().toISOString(),
    checks:labels.map(label => check(label, checks.check_runs, scope)),
    review:review(reviews, scope, before.user.id),
  }
}
