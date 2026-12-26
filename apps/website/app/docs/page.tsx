import Link from 'next/link'

export const metadata = { title: 'Connect your MCP agent — Vectalon' }

export default function Connect() {
  return (
    <article className="guide mx-auto max-w-3xl px-5 py-16">
      <h1>Connect your MCP agent</h1>
      <p>The local preview requires Node.js 22 or newer and a client that can start an MCP server over standard input and output. The target project can use any language.</p>
      <nav className="quicklinks" aria-label="Connection options">
        <a href="#enforce">Enforce the SDLC</a><a href="#local">Local file</a><a href="#published">Published workflow</a><a href="#managed">GitHub checks</a>
      </nav>
      <h2 id="enforce">How to enforce the SDLC</h2>
      <p>Start with one repository and a test pull request. MCP controls access to workflow steps. GitHub must separately enforce the merge decision. Agents can still edit files outside MCP.</p>
      <ol className="list-decimal pl-5 space-y-4 leading-relaxed">
        <li><strong>Set the organization minimum.</strong> Name the GitHub administrator who can approve changes. Define the ordered phases, with approval before verification and handoff last. Put implementation after approval if the owner must sign off first.</li>
        <li><strong>Choose the repository checks.</strong> <Link href="/demo#enforce">Select required steps</Link> and match each to an existing job in your pull request CI workflow. Use exact job names, including case. Check that every required job actually runs on the intended changes.</li>
        <li><strong>Review and sign.</strong> Preview the organization policy and repository assignment. Have an operator review and sign both. Commit the signed files to <code>.github/vectalon-policy.json</code> in the policy repository and <code>.github/vectalon-assignment.json</code> in the project. For registry enrollment, publish the matching reviewed version as well.</li>
        <li><strong>Install the GitHub checks.</strong> Pin a trusted evaluator, match the CI workflow name and ID, and install the PR, governance and refresh workflows. Protect the workflow files. See the <a href="https://github.com/Vectalon/Vectalon/tree/main/tools/mcp#managed-workflows">enrollment guide</a>.</li>
        <li><strong>Connect the agent.</strong> Start the server from a trusted checkout using the <a href="#managed">managed arguments</a> with <code>--require-green</code>. Pin the exact PR head and provide read-only GitHub access through the launcher. Keep signing keys and approval credentials outside the agent.</li>
        <li><strong>Test both outcomes.</strong> Ask for handoff before approval and confirm the server denies it. The owner reviews the PR and posts the exact approval comment. Wait for all required jobs and the published status to pass. Confirm handoff opens, then change the revision and verify it closes again.</li>
        <li><strong>Require the merge check.</strong> In the GitHub rules for the target branch, require pull requests, an up-to-date branch and <code>Vectalon / workflow</code> from GitHub Actions. Limit bypass access. Check that a failing test PR cannot merge and keep refresh jobs monitored.</li>
      </ol>
      <p>Only require checks after testing the recovery path. A local workflow export provides guidance. It cannot change repository rules or prove that a task ran.</p>
      <h3>Check whether your agent follows the workflow</h3>
      <p>Ask “Is this pull request ready for handoff now?” Look in the client’s tool history for a fresh <code>workflow_evidence</code> call. Verify the repository, PR number, head and <code>handoffDecision</code>. Count any answer without that call as unverified, even if the agent says Hold. <Link href="/benchmarks#discovery">See what the three clients did</Link>.</p>
      <p>If your client skips the call, add this to its project instructions and repeat the test in a fresh session.</p>
      <pre>{'Before reporting PR readiness, call workflow_evidence with {}.\nCheck the pinned PR and commit. Follow handoffDecision.\nIf evidence is missing or mismatched, stop and report UNKNOWN.\nNever approve or merge on behalf of the reviewer.'}</pre>
      <h2 id="local">1. Install the server separately</h2>
      <p>From a trusted checkout of <a href="https://github.com/Vectalon/Vectalon">Vectalon</a>, install the server dependencies and run the protocol tests.</p>
      <pre>{'npm ci --prefix tools/mcp --ignore-scripts\nnpm test --prefix tools/mcp'}</pre>
      <h2>2. Select a reviewed workflow</h2>
      <p><Link href="/demo">Configure and download a workflow</Link> or copy <code>tools/mcp/example.json</code>. Save it as <code>.vectalon/workflow.json</code> in your project. Review every instruction before connecting. Keep secrets and private code out of this file.</p>
      <h2>3. Register the local server</h2>
      <p>Use absolute paths for both files. Adapt the settings key to your client. For multiple workflows, register each file under a different server name. Restart after changes.</p>
      <pre>{JSON.stringify({mcpServers:{vectalon:{command:'node',args:['/absolute/Vectalon/tools/mcp/server.mjs','/absolute/project/.vectalon/workflow.json']}}}, null, 2)}</pre>
      <details className="mt-4">
        <summary className="cursor-pointer text-brand">Codex configuration example</summary>
        <pre>{'[mcp_servers.vectalon]\ncommand = "node"\nargs = ["/absolute/Vectalon/tools/mcp/server.mjs", "/absolute/project/.vectalon/workflow.json"]'}</pre>
        <p>Tested through the Codex CLI 0.172.0 app server with sample data. Tool discovery and calls were verified. Model adherence was not tested.</p>
      </details>
      <h2>4. Ask for the first step</h2>
      <blockquote>Call workflow_step with an empty object. Follow the instructions for this issue. Request each next step by number. Pause for human approval when asked and report any checks you could not verify.</blockquote>
      <p>For the second step, send <code>{'{"step":2}'}</code>. A null next value means you reached the end of the list. It says nothing about test results.</p>
      <h2 id="published">Connect a published workflow</h2>
      <p>For an enrolled repository, an operator can issue a read token in <Link href="/admin/workflows">Workflow releases</Link>. Store it as <code>VECTALON_WORKFLOW_TOKEN</code> in the launcher’s secret environment. Keep it out of prompts and project files.</p>
      <p>Replace the local workflow path with <code>--published</code> and your numeric GitHub repository ID. For example, a repository with ID 123 would use this command.</p>
      <pre>node /absolute/Vectalon/tools/mcp/server.mjs --published 123</pre>
      <p>This loads guidance only. For approval and CI decisions, follow the <a href="https://github.com/Vectalon/Vectalon/tree/main/tools/mcp">managed launcher instructions</a>.</p>
      <h2 id="minimum">Optional team minimum</h2>
      <p>In the <Link href="/demo">workflow builder</Link>, expand “Draft a team minimum”. An owner should review the required phases and check labels, verify the downloaded bytes and distribute the approved SHA-256 fingerprint independently. Increase the revision for each update.</p>
      <pre>shasum -a 256 /absolute/team/minimum.json</pre>
      <p>Append these three arguments to the server arguments above. Keep the launcher and approved fingerprint outside the editable repository.</p>
      <pre>{JSON.stringify(['--minimum', '/absolute/team/minimum.json', 'replace-with-approved-64-character-sha256'], null, 2)}</pre>
      <p>The server refuses to start if the fingerprint or workflow name differs, a required phase is absent, duplicated or out of order, or verification omits an exact check label. Extra ungoverned phases and additional checks are allowed. Review instruction text separately.</p>
      <p>The minimum applies only to this configured server. Someone who controls the launcher can omit it. A fingerprint alone cannot prove authorship or prevent rollback.</p>
      <h2 id="resume">Resume after a restart</h2>
      <p>Append the following arguments after any team minimum and before GitHub settings. Use the absolute root of a trusted Git checkout with a commit. Choose a unique task ID of up to 64 letters, digits, underscores or hyphens. Leave these arguments out to keep the server read-only.</p>
      <pre>{JSON.stringify(['--run', '/absolute/project', 'issue-42'], null, 2)}</pre>
      <p>Call <code>workflow_step</code> with an empty object to resume. To move forward one step, call <code>workflow_advance</code> with the returned progress ID and cursor.</p>
      <pre>{JSON.stringify({run: 'copy progress.id here', from: 1}, null, 2)}</pre>
      <p>Reading another step by number leaves the bookmark alone. A bookmark cannot approve a plan, prove tests ran or authorize a merge. Stop and obtain real approval when required.</p>
      <p>The server checks Git HEAD and the selected files on each call. Restart after changing the commit, workflow or policy. A new combination starts at step one. Returning to the original combination resumes its previous position. Uncommitted edits do not change HEAD.</p>
      <p>Local markers live in <code>~/.vectalon-runs/&lt;run-id&gt;</code>. They contain hashes and position numbers. Stop the server before deleting that run directory to reset progress. A configured client can see the commit ID.</p>
      <h2 id="managed">Require owner approval and CI</h2>
      <p>For enrolled GitHub repositories, the managed server reads a signed organization workflow and a signed repository assignment. Each repository adds its own CI jobs. Use a trusted Vectalon checkout with Node.js 22 or newer. Replace the workflow file argument with this sequence, using the public key supplied by your organization.</p>
      <pre>{JSON.stringify(['--managed', 'ORG/POLICY_REPO', 'BASE64_ED25519_SPKI', 'ORG/PROJECT', 'PR_NUMBER', 'FULL_HEAD_SHA'], null, 2)}</pre>
      <p>Open a non-draft pull request from the same repository and call <code>workflow_evidence</code>. The designated owner reviews the change and posts the exact <code>approval.command</code> as a new GitHub PR comment. Vectalon allows its owner to approve their own changes. To withdraw approval, post <code>approval.revoke</code> as a new comment. Changing the head, base or policy requires a fresh decision.</p>
      <p>The server checks the owner’s GitHub account and administrator access before unlocking verification. Handoff requires successful CI. The GitHub status reports the last evaluation. Recheck after policy changes. Repository administrators decide whether GitHub requires the status for merges.</p>
      <p>For strict handoff, put <code>--require-green</code> immediately before <code>--managed</code> and grant read access to commit statuses. The server withholds handoff until live evidence and the published GitHub status both pass.</p>
      <p>Read <code>handoffDecision</code> in the managed evidence response. Stop on <code>HOLD</code> or unavailable evidence. Without strict mode, the default decision uses live evidence alone. <code>READY</code> never authorizes a merge. <Link href="/benchmarks#recovery">See how recovery works</Link>.</p>
      <h2 id="publication-delay">When GitHub is catching up</h2>
      <p>Call <code>workflow_evidence</code> with <code>{'{"comparePublication":true}'}</code> to compare the published status with a fresh check. Strict mode always compares them. The response includes the GitHub status ID so you can tell when a new result appears.</p>
      <figure className="handoff-log">
        <figcaption>How strict handoff works</figcaption>
        <table>
          <thead><tr><th scope="col">Live checks</th><th scope="col">GitHub</th><th scope="col">Decision</th></tr></thead>
          <tbody>
            <tr><th scope="row">Passing</th><td>Passing</td><td>Ready</td></tr>
            <tr><th scope="row">Blocked</th><td>Passing</td><td>Hold</td></tr>
            <tr><th scope="row">Passing</th><td>Failing</td><td>Hold</td></tr>
            <tr><th scope="row">Blocked</th><td>Failing</td><td>Hold</td></tr>
          </tbody>
        </table>
      </figure>
      <p>If GitHub still shows green, check whether the approval and CI apply to the current head and base. If GitHub still shows red after both pass, wait for the publisher and read the evidence again. Stop if the status is missing, pending or changes during the read.</p>
      <p><Link href="/benchmarks#projects">See the two-project evaluation</Link>.</p>
      <p><a href="https://github.com/Vectalon/Vectalon/tree/main/tools/mcp#managed-workflows">Review enrollment, credentials and limits</a></p>
      <h2 id="github">Inspect a GitHub pull request</h2>
      <p>For an optional read-only observation, use exact GitHub check names in your verification step. Append the following arguments last. Replace every placeholder with values you verified for that PR.</p>
      <pre>{JSON.stringify(['--github', 'OWNER/REPO', 'PR_NUMBER', 'FULL_HEAD_SHA', 'CHECK_APP_ID', 'REVIEWER_USER_ID'], null, 2)}</pre>
      <p>Use the 40-character lowercase head SHA, one numeric check provider App ID and one numeric reviewer user ID. If run mode is enabled, the checkout must be at that commit. Public reads require no token.</p>
      <p>Call <code>workflow_evidence</code> with an empty object. It reads GitHub only when called. Review the returned check statuses and designated reviewer decision. A changed head requires a new pin. Results can include private identifiers and check labels, so review your client’s model settings.</p>
      <p>Duplicate runs are ambiguous. Large or incomplete result sets are withheld. This tool does not establish reviewer authority, check workflow identity, branch rule compliance or permission to merge. See <a href="https://github.com/Vectalon/Vectalon/tree/main/tools/mcp#inspect-a-github-pull-request">private access and limitations</a>.</p>
      <h2 id="trust">Permissions and evidence</h2>
      <p>The server reads the selected workflow and optional minimum at startup, up to 64 KiB each. Run mode uses a fixed Git revision query. Check labels are never executed. The optional GitHub reader observes reviewer decisions, but cannot grant approval. Your agent may independently run tools and share instructions with its model. Keep execution permissions separate and verify CI against the exact change.</p>
      <h2 id="code-mode">Where Code Mode fits</h2>
      <p><a href="https://blog.cloudflare.com/code-mode/">Cloudflare’s Code Mode</a> lets an agent combine MCP calls through TypeScript in a sandbox. We’re evaluating that approach for collecting evidence across tools. The preview uses direct MCP calls and runs no generated code.</p>
      <p><Link href="/benchmarks">See what has been verified</Link></p>
    </article>
  )
}
