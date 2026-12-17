import Link from 'next/link'

export const metadata = { title: 'Connect your MCP agent — Vectalon' }

export default function Connect() {
  return (
    <article className="guide mx-auto max-w-3xl px-5 py-16">
      <h1>Connect your MCP agent</h1>
      <p>The local preview requires Node.js 22 or newer and a client that can start an MCP server over standard input and output. The target project can use any language.</p>
      <h2>1. Install the server separately</h2>
      <p>From a trusted checkout of <a href="https://github.com/Vectalon/Vectalon">Vectalon</a>, install the server dependencies and run the protocol tests.</p>
      <pre>{'npm ci --prefix tools/mcp --ignore-scripts\nnpm test --prefix tools/mcp'}</pre>
      <h2>2. Select a reviewed workflow</h2>
      <p><Link href="/demo">Configure and download a workflow</Link> or copy <code>tools/mcp/example.json</code>. Save it as <code>.vectalon/workflow.json</code> in your project. Review every instruction before connecting. Keep secrets and private code out of this file.</p>
      <h2>3. Register the local server</h2>
      <p>Use absolute paths for both files. Adapt the settings key to your client. For multiple workflows, register each file under a different server name. Restart after changes.</p>
      <pre>{JSON.stringify({mcpServers:{vectalon:{command:'node',args:['/absolute/Vectalon/tools/mcp/server.mjs','/absolute/project/.vectalon/workflow.json']}}}, null, 2)}</pre>
      <h2>4. Ask for the first step</h2>
      <blockquote>Call workflow_step with an empty object. Follow the instructions for this issue. Request each next step by number. Pause for human approval when asked and report any checks you could not verify.</blockquote>
      <p>For the second step, send <code>{'{"step":2}'}</code>. A null next value means you reached the end of the list. It says nothing about test results.</p>
      <h2 id="trust">Permissions and evidence</h2>
      <p>The server reads one file up to 64 KiB at startup. It cannot run commands, verify approval or remember progress. Your agent may independently run tools and share instructions with its model. Keep execution permissions separate and verify CI against the exact change.</p>
      <h2 id="code-mode">Where Code Mode fits</h2>
      <p><a href="https://blog.cloudflare.com/code-mode/">Cloudflare’s Code Mode</a> lets an agent combine MCP calls through TypeScript in a sandbox. We’re evaluating that approach for collecting evidence across tools. The preview uses direct MCP calls and runs no generated code.</p>
      <p><Link href="/existing">Existing SDK documentation and billing</Link></p>
    </article>
  )
}
