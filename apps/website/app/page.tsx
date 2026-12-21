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
      </header>
      <WorkflowStudio/>
      <section className="spread setup" id="pr-readiness">
        <div>
          <h2>What changed since approval?</h2>
          <p>A new commit can make yesterday’s approval stale. Vectalon checks the revision under review against your signed policy and the results from CI.</p>
          <p><Link href="/benchmarks">Explore verification results</Link></p>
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
