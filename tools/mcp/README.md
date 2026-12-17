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

The read-only tool loads an explicit workflow and optional minimum, each a regular JSON file up to 64 KiB. It never executes check labels or reads application source. Optional run mode queries Git HEAD. An agent may independently use other tools, so review its permissions. Step numbers are navigational. No authentication of approvers, check runner, mandatory enrollment or GitHub status is included.

The pinned [v1 schema](workflow-v1.schema.json) comes from Core at `workflows/workflow-v1.schema.json`. Keep it byte-identical when updating the projection. Check with `cmp ../core/workflows/workflow-v1.schema.json tools/mcp/workflow-v1.schema.json` from the Vectalon root with sibling checkouts. A workflow has a lowercase identifier and 1–32 ordered steps. Repeat a phase as needed. Check labels are descriptive data.

## Local team minimum

Optionally append `--minimum /absolute/team/minimum.json <approved-sha256>` to the server arguments. See [example minimum](minimum.example.json). Use a team-reviewed policy and a fingerprint obtained from the owner through a trusted channel. Keep the launcher settings and fingerprint outside the editable repository. Do not automatically derive a trusted pin from an unreviewed file. Increment the revision and update the pin on each approved change.

At startup the server checks the exact file digest, schema and workflow name. Required phases must each appear once and in order. Additional phases and checks are allowed. The verification step must contain every required check label verbatim. The tool returns a workflow digest and, when configured, the policy revision and digest. Review phase text independently. These checks cannot prevent someone with control over the launcher from removing the minimum, selecting an older configuration or skipping guidance.

For an optional Codex app-server transport smoke test, run `node tools/mcp/codex-smoke.mjs` from the repository root with Codex CLI installed. This uses an isolated temporary home and does not submit a model turn. The same minimum arguments can be supplied for the bundled example workflow. To exercise a browser export, put `--fixture /absolute/workflow.json` before those arguments. Use only reviewed sample data. The smoke test checks phase, check labels, sequence and file identities without making any model call.

## Resume a local task

Append `--run /absolute/project issue-42` after the optional minimum and before any GitHub arguments. The project must be a trusted Git root with a commit. Use a fresh task identifier for each unit of work (1–64 ASCII letters, digits, hyphens or underscores). The default without this flag remains read-only and works without Git.

1. Call `workflow_step` with `{}`. It returns the saved step, or step one, including `progress.id`, `progress.revision` and `progress.cursor`. Numbered reads browse without moving.
2. After reviewing the current instruction and obtaining any approval separately, call `workflow_advance` with `{"run":"<progress.id>","from":1}`, replacing 1 with the current cursor. It moves one position only. If another client moves first, read the current position again. There is no completion or approval operation.
3. Restart the same server to resume. A changed commit, policy or workflow invalidates live calls. Restart to use the new configuration. Returning to the exact prior identity resumes its position. Uncommitted edits do not affect Git HEAD. These are bookmarks, never check results.

Run mode invokes a fixed Git revision query, rereads the selected files, and stores position markers under `~/.vectalon-runs/<run-id>`. The ID is a digest of the canonical checkout path, task ID, commit, workflow and policy. Markers contain hashes, with step numbers as filenames. They contain no prompts or project contents. The client sees the commit and hashes. The host user controls the state and can alter or delete it. Stop clients before removing one run directory to reset it. Use a private home directory with local hard-link support.

## Inspect a GitHub pull request

This optional advisory tool observes one GitHub.com PR. It never posts, merges, advances a bookmark or grants approval. Set verification check labels to the exact GitHub check-run names. Append these launcher arguments **last**, after any minimum and run settings.

```text
--github OWNER/REPO PR_NUMBER FULL_HEAD_SHA CHECK_APP_ID REVIEWER_USER_ID
```

Use the PR head commit (40 lowercase hex characters), a trusted numeric GitHub App ID and one designated human reviewer’s numeric GitHub user ID. When using local run mode the checkout HEAD must match the pin. Confirm the configured app, labels, reviewer authority and repository independently. A check name and app ID cannot establish which workflow definition ran. Do not use this preview as a merge gate.

Ask the agent to call `workflow_evidence` with `{}`. The launcher fixes the target. GitHub is read only on an explicit call. Public reads need no credential. For private access, supply `VECTALON_GITHUB_TOKEN` to this server process through a secure launcher with read-only access to pull requests and checks for the selected repository. Never put tokens into the workflow, prompts, command arguments or source control. No generic GitHub credential is picked up automatically.

Each request reads PR metadata, check runs for the pinned revision, chronological reviews and then PR metadata again. The client receives identifiers, configured check labels, statuses, file fingerprints and observation time. Review bodies, source files, log contents and credentials are not returned. Treat metadata as potentially private when using remote models. No evidence is persisted by this server.

- A changed, closed or draft PR, local revision mismatch or incomplete response cannot yield a complete observation. Restart with a reviewed new pin after a push.
- The tool reads a single page. It withholds observations for more than 100 runs or 100 or more reviews. Duplicate matching runs are ambiguous. Legacy commit statuses, branch rules, team membership, merge queues and code-owner resolution are outside scope.
- A review observation concerns only the specified user. A dismissal or request for changes supersedes an earlier approval. A comment alone does not approve anything. Confirm all other blockers on GitHub.
