import Link from 'next/link'
import { WorkflowBuilder } from '../components/WorkflowBuilder'
import { ReviewExample } from '../components/ReviewExample'

export default function Home() {
  return (
    <div className="studio">
      <section className="spread">
        <div className="pitch">
          <h1>Your coding agent.<br />Your team’s workflow.</h1>
          <p>Give your agent a repeatable path from requirements to review. Configure the steps once and serve them through the Model Context Protocol (MCP) in any project language.</p>
          <div className="actions">
            <Link className="btn-primary" href="/demo">Build a workflow</Link>
            <Link href="/docs">Connect an agent</Link>
          </div>
          <aside><strong>Local preview.</strong> Run the server alongside your agent. Your project needs no new SDK. Managed workflows pause for owner approval and CI.</aside>
        </div>
        <WorkflowBuilder compact />
      </section>
      <section className="spread process" id="workflow">
        <div>
          <h2>Keep the process. Change the checks.</h2>
          <p>Choose an Angular, JavaScript, TypeScript, Swift or Ruby example, or enter your own checks. These are editable labels for the agent. Your team decides how to verify the work.</p>
        </div>
        <dl>
          <dt>Define the work</dt>
          <dd>Write acceptance criteria, plan the change and decide when the agent should ask for approval.</dd>
          <dt>Connect a compatible agent</dt>
          <dd>Point a local MCP client at the reviewed JSON file. The agent can request one step at a time. Enable a local bookmark to resume the same task after a restart.</dd>
          <dt>Review the evidence</dt>
          <dd>Run your checks independently. Ask a reviewer to compare the diff and actual results with the original request.</dd>
        </dl>
      </section>
      <section className="spread setup" id="pr-readiness">
        <div>
          <h2>What would block a merge?</h2>
          <p>Inspect GitHub check runs and a designated reviewer’s decision for an exact commit. Explore these examples to see why a new commit can make an earlier result stale.</p>
          <p>A signed team policy controls which checks must pass before handoff. <Link href="/docs#managed">Set up managed workflows</Link>.</p>
        </div>
        <ReviewExample />
      </section>
    </div>
  )
}
