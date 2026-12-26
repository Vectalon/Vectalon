import Link from 'next/link'
import { WorkflowStudio } from '../components/WorkflowStudio'

export default function Home() {
  return (
    <div className="studio">
      <header className="intro">
        <h1>One workflow for<br/><em>every AI coding agent.</em></h1>
        <p>Give your agents a shared path from issue to merge. Vectalon delivers your team’s workflow over MCP, across languages and repositories.</p>
        <div className="actions">
          <Link className="btn-primary" href="/demo">Build a workflow <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden><path d="M2 10h15m-6-6 6 6-6 6"/></svg></Link>
          <Link className="connect" href="/docs">Connect an agent</Link>
        </div>
        <a className="proof-link" href="#film">Watch the 60-second demo</a>
        <span aria-hidden="true"> · </span>
        <Link className="proof-link" href="/benchmarks#logs">Inspect the test logs</Link>
      </header>
      <WorkflowStudio/>
      <section className="film" id="film">
        <h2>When a green check goes stale</h2>
        <p>Follow three coding agents through the same pull request and see what happened in the 52 seconds before GitHub refreshed.</p>
        <video controls playsInline preload="none" width="1920" height="1080" poster="/demo/vectalon.jpg" aria-label="Vectalon product demo with on-screen text and instrumental music">
          <source src="/demo/vectalon.mp4" type="video/mp4" />
          <track kind="captions" src="/demo/vectalon.vtt" srcLang="en" label="English" />
        </video>
        <footer><Link href="/benchmarks#logs">Inspect PR #83 and the client logs →</Link><a href="/demo/vectalon.mp4" download="Vectalon-demo.mp4">Download MP4</a></footer>
        <details><summary>Read the demo transcript</summary>
          <p>Vectalon delivers one team workflow to Codex, Claude Code and OpenCode over MCP. Choose the checks each project requires, review and sign the configuration, then connect the agent. On GitHub PR #83 all three clients received the handoff step after owner approval, CI and the published status passed. A change to main invalidated approval. GitHub still showed green, but Vectalon denied all three handoff requests before the status refreshed. Each client answered Hold. The recorded calls show what happened. A required GitHub check separately protects merges.</p>
        </details>
      </section>
      <section className="spread setup" id="pr-readiness">
        <div>
          <h2>What changed since approval?</h2>
          <p>A new commit can make yesterday’s approval stale. Vectalon checks the revision under review against your signed policy and the results from CI.</p>
          <p><Link href="/benchmarks#logs">Explore verification results</Link></p>
        </div>
        <div className="directory">
          <Link href="/docs#minimum"><strong>Set organization rules</strong><span>Require phases and check labels across repositories.</span></Link>
          <Link href="/docs#managed"><strong>Connect a managed workflow</strong><span>Give agents the reviewed steps without adding a project SDK.</span></Link>
          <Link href="/docs#local"><strong>Request the first step</strong><span>See how an MCP client requests the next step.</span></Link>
        </div>
      </section>
    </div>
  )
}
