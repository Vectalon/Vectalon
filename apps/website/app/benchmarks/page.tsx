import Link from 'next/link'

export const metadata = { title: 'Workflow verification — Vectalon' }

export default function Verification() {
  return (
    <article className="guide mx-auto max-w-3xl px-5 py-16">
      <h1>What we’ve verified</h1>
      <p>These checks cover the workflow server and its connection to a coding client. They do not measure whether a model writes better code or follows approvals.</p>
      <h2>When the base branch changed</h2>
      <p>Three approved pull requests kept the same head commit. After a push to each base branch, GitHub automatically refreshed the check. All three changed from passing to failing.</p>
      <figure className="timings">
        <figcaption>Time from refresh run creation to failing status</figcaption>
        {([['Vectalon #83',41],['Core #22',40],['Admin #19',43]] as const).map(([label, seconds]) =>
          <div key={label}><span>{label}</span><div><i style={{width:seconds*2+'%'}} /></div><strong>{seconds} s</strong></div>
        )}
      </figure>
      <p>Each approval was stale and CI evidence for the new base was missing. These are three individual observations. <a href="https://github.com/Vectalon/Vectalon/blob/main/docs/release-roadmap/README.md">Read the run records</a>.</p>
      <h2>Browser to Codex</h2>
      <p>On 17 December 2026 we exported four templates with six project examples each, including Angular, JavaScript, TypeScript, Swift, Ruby and custom labels. We tested the 24 configurations and matching minimums through the Codex CLI 0.172.0 app server. All 114 calls matched the expected phase, sequence, checks and file fingerprints.</p>
      <p>The examples use check labels. No model ran, no application was compiled and no CI result was inferred.</p>
      <h2>Policy and restart checks</h2>
      <p>The test suite exercises malformed configurations, altered policy fingerprints, omitted checks, changed commits, duplicate advances, corrupted markers and restarting a local server. Each returned step remains marked unverified.</p>
      <h2>Read-only GitHub observation</h2>
      <p>On 17 December 2026 the MCP tool inspected <a href="https://github.com/Vectalon/Vectalon/pull/80">PR #80</a> at commit <code>375200fa3fcf</code>. It reported a skipped test job, a failed validation job and a CodeQL result from a different app. A deliberately absent label returned missing. This was a point-in-time integration test with a sample reviewer ID, not a merge recommendation.</p>
      <h2>Managed workflow</h2>
      <p>A <a href="https://github.com/Vectalon/Vectalon/actions/runs/50043673001">read-only Actions run</a> withheld handoff on PR #80. The owner decision was missing, one job failed and another was skipped. This exercise covers a blocked change. On PR #81, CI stayed green while the owner <a href="https://github.com/Vectalon/Vectalon/actions/runs/50049296255">approved</a>, <a href="https://github.com/Vectalon/Vectalon/actions/runs/50050119893">revoked</a> and <a href="https://github.com/Vectalon/Vectalon/actions/runs/50050502962">approved again</a>. The status passed, failed and passed again. We observed the same sequence in two private repositories. Only the public repository requires the status to merge.</p>
      <h2>Reproduce the checks</h2>
      <p>Use a trusted checkout with Node.js 22 or newer and Git. The final command also needs Codex CLI and runs an isolated transport check without a model turn.</p>
      <pre>{'npm ci --prefix tools/mcp --ignore-scripts\nnpm test --prefix tools/mcp\nnode tools/mcp/codex-smoke.mjs'}</pre>
      <p><Link href="/docs#resume">Try resumable workflows</Link> or <a href="https://github.com/Vectalon/Vectalon/tree/main/tools/mcp">inspect the test code</a>.</p>
    </article>
  )
}
