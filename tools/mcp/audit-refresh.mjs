// Read-only operator diagnostic. Run from a trusted checkout with gh authenticated.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { managed, target } from './organization.mjs'

const [repo, number] = process.argv.slice(2)
const { central, publicKey } = JSON.parse(readFileSync(new URL('./managed-launcher.json', import.meta.url)))
const read = async path => JSON.parse(execFileSync('gh', ['api', 'repos/' + path], {
  encoding: 'utf8', maxBuffer: 4194304, timeout: 20000, stdio: ['ignore', 'pipe', 'ignore']
}))

try {
  target([central, publicKey, repo, number, '0'.repeat(40)])
  const pr = await read(repo + '/pulls/' + number)
  const head = pr.head.sha
  const scope = target([central, publicKey, repo, number, head])
  const statusPath = repo + '/commits/' + head + '/statuses?per_page=100'
  const statuses = async () => (await read(statusPath)).filter(s => s.context === 'Vectalon / workflow')
  const [current, previous] = await statuses()
  const report = await (await managed(scope, read)).evaluate()
  const prefix = 'https://github.com/' + repo + '/actions/runs/'
  const runId = current?.target_url?.startsWith(prefix) ? current.target_url.slice(prefix.length) : ''
  const run = /^[1-9][0-9]*$/.test(runId) ? await read(repo + '/actions/runs/' + runId) : null
  const latest = await read(repo + '/pulls/' + number)
  if (latest.head.sha !== head || latest.base.sha !== pr.base.sha || latest.state !== 'open' ||
      latest.draft || (await statuses())[0]?.id !== current?.id) throw Error('Changed during observation')

  const observed = previous?.state === 'success' && current?.state === 'failure' &&
    current.creator?.login === 'github-actions[bot]' && previous.creator?.login === 'github-actions[bot]' &&
    run?.event === 'push' && run.path === '.github/workflows/vectalon-refresh.yml' &&
    run.head_branch === 'main' && run.head_sha === pr.base.sha && run.repository.id === pr.base.repo.id &&
    report.approval.status === 'stale' && !report.passed
  console.log(JSON.stringify({ repo, number: scope.number, head, base: pr.base.sha,
    previous: previous?.state, current: current?.state, runId, approval: report.approval.status,
    ci: report.ci.status, observed }, null, 2))
  if (!observed) process.exitCode = 1
} catch {
  console.error('Refresh audit unavailable. Check gh access, policy, PR state and revision stability.')
  process.exitCode = 2
}
