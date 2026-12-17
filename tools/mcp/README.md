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

The read-only tool loads a single regular JSON file up to 64 KiB. It never executes commands or fetches repository contents. An agent may independently use other tools, so review its permissions. Step numbers are navigational. No authentication of approvers, progress storage, check runner, enforced minimum or GitHub status is included.

The pinned [v1 schema](workflow-v1.schema.json) comes from Core at `workflows/workflow-v1.schema.json`. Keep it byte-identical when updating the projection. Check with `cmp ../core/workflows/workflow-v1.schema.json tools/mcp/workflow-v1.schema.json` from the Vectalon root with sibling checkouts. A workflow has a lowercase identifier and 1–32 ordered steps. Repeat a phase as needed. Check labels are descriptive data.
