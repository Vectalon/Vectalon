# Configure Vectalon for an MCP agent

Source preview for Node.js 22+ with npm. No SDK installation in the target project. Use one server entry per approved workflow. The project can use any language. Only the MCP server needs Node.

1. From this checkout run `npm ci --prefix tools/mcp --ignore-scripts`. Verify with `npm test --prefix tools/mcp`.
2. Copy [example.json](example.json) to a reviewed location such as your project’s `.vectalon/workflow.json`. Customize the steps and check labels. Review the entire file before starting the server. Treat changes from branches and third parties as untrusted. Do not put secrets, code or private data in the configuration. An MCP client may send tool output to its configured model.
3. In a client supporting local stdio servers, set the command and arguments below using absolute paths. Adapt the outer settings key to the client. Restart after editing the file.

```json
{
  "mcpServers": {
    "vectalon": {
      "command": "node",
      "args": ["/absolute/Vectalon/tools/mcp/server.mjs", "/absolute/project/.vectalon/workflow.json"]
    }
  }
}
```

Ask the agent to call `workflow_step` with `{}`, follow the instructions within its permissions, and request each next position with e.g. `{"step":2}`. Pause at approval steps for human input. Only report evidence you actually observed. A null next position means the end of the list.

The read-only tool loads an explicit workflow and optional minimum, each a regular JSON file up to 64 KiB. It never executes commands or fetches repository contents. An agent may independently use other tools, so review its permissions. Step numbers are navigational. No authentication of approvers, progress storage, check runner, mandatory enrollment or GitHub status is included.

The pinned [v1 schema](workflow-v1.schema.json) comes from Core at `workflows/workflow-v1.schema.json`. Keep it byte-identical when updating the projection. Check with `cmp ../core/workflows/workflow-v1.schema.json tools/mcp/workflow-v1.schema.json` from the Vectalon root with sibling checkouts. A workflow has a lowercase identifier and 1–32 ordered steps. Repeat a phase as needed. Check labels are descriptive data.

## Local team minimum

Optionally append `--minimum /absolute/team/minimum.json <approved-sha256>` to the server arguments. See [example minimum](minimum.example.json). Use a team-reviewed policy and a fingerprint obtained from the owner through a trusted channel. Keep the launcher settings and fingerprint outside the editable repository. Do not automatically derive a trusted pin from an unreviewed file. Increment the revision and update the pin on each approved change.

At startup the server checks the exact file digest, schema and workflow name. Required phases must each appear once and in order. Additional phases and checks are allowed. The verification step must contain every required check label verbatim. The tool returns a workflow digest and, when configured, the policy revision and digest. Review phase text independently. These checks cannot prevent someone with control over the launcher from removing the minimum, selecting an older configuration or skipping guidance.

For an optional Codex app-server transport smoke test, run `node tools/mcp/codex-smoke.mjs` from the repository root with Codex CLI installed. This uses an isolated temporary home and does not submit a model turn. The same minimum arguments can be supplied for the bundled example workflow. To exercise a browser export, put `--fixture /absolute/workflow.json` before those arguments. Use only reviewed sample data. The smoke test checks phase, check labels, sequence and file identities without making any model call.
