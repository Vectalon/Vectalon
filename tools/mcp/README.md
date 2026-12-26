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

## Managed workflows

Install dependencies in a trusted Vectalon checkout. Enroll repositories by signing the Core organization and assignment contracts with the Admin signer. Publish the signed organization envelope at .github/vectalon-policy.json on the central main branch and each signed .github/vectalon-assignment.json on its target main branch. Bind the organization, source and target IDs, minimum revision, CI workflow ID and required job names. Update managed-launcher.json in a trusted evaluator checkout and pin that commit in every vectalon-gate.yml. Match the workflow_run name to the target CI. Keep signing keys and reviewer credentials away from agents and CI.

Use a dedicated read-only VECTALON_GITHUB_TOKEN with access to both repositories, including contents, Actions, pull requests and collaborator metadata. Anonymous public reads have limited quota. From the trusted checkout run either command with the actual values substituted.

```sh
node tools/mcp/check-pr.mjs ORG/PROJECT PR_NUMBER
node tools/mcp/server.mjs --managed ORG/CENTRAL BASE64_ED25519_SPKI ORG/PROJECT PR_NUMBER FULL_HEAD_SHA
```

Optionally append the run arguments above. Call workflow_evidence or read the Actions evaluation log. After reviewing the exact change, the configured GitHub administrator posts approval.command verbatim as a new PR comment. Vectalon permits its owner to do this on their own PRs. Post approval.revoke to withdraw. Keep the comment history intact. Deleting a decision can expose an earlier decision. Edited and app-delegated decisions are rejected. The challenge includes both revisions, PR, author, policy and assignment. Restart with updated pins after changes.

Only open, same-repository, non-draft PRs qualify. The evaluator rejects changed CI definitions, incomplete results, 100 or more comments, ambiguous runs and missing or unsuccessful jobs. Review scripts called by CI separately. Exit codes are 0 for passed, 1 for blocked and 2 for unavailable. Manual Actions dispatch is diagnostic only. PR, decision and CI events trigger evaluation and a separate status job. A status is a snapshot. Base updates, policy updates and permission changes may leave it stale. Recheck directly before merging. The managed evaluator withholds success unless exactly one open PR targeting the branch has that head. It stops if a complete listing cannot be obtained in ten pages of 50. A status can still be shared before reevaluation. Protect trusted workflows and launchers separately. Managed mode gates tool responses only. Local guidance, direct pushes and merges remain possible without additional repository controls.

### Refresh previously passing decisions

A main push runs **Refresh Vectalon approvals** for previously successful open PRs from this repository. After changes to an external policy or administrator access, run that workflow manually on main in each affected repository. It republishes results. The separate **Vectalon governance** diagnostic accepts one PR number and does not publish. A PR state change emits a read-only signal and the default-branch workflow reads the current PR independently.

To verify invalidation, leave a passing PR open, advance main with a different reviewed change and inspect the refresh run. Confirm that the original head now has a failed status and the old decision is stale. Update the branch, wait for CI and obtain a fresh owner decision. Refresh is asynchronous. A failed discovery job or a list over 256 candidates requires operator attention.

### Publish a signed policy and refresh both private repositories

Use a trusted operator checkout at the Vectalon repository root. The operator needs Git push access over SSH for publication and GitHub CLI permission to run Actions in Core and Admin. Keep that write access out of the MCP server and public workflows.

1. Run `node tools/mcp/publish-policy.mjs --check` to read the current signed policy revision from GitHub.
2. Prepare a reviewed signed successor in a single commit directly above central main, changing only `.github/vectalon-policy.json`. Run `node tools/mcp/publish-policy.mjs --push` where direct pushes are permitted. The command verifies the signature, source, revision and gate order, pushes the exact commit, confirms the remote SHA and requests both refreshes concurrently.
3. For a regular merge, external role change or partial delivery, use `node tools/mcp/publish-policy.mjs --refresh` from the trusted checkout. It requests the same two refreshes without pushing. A plain Git push or merge does not invoke this command. The private hourly schedules remain a fallback and may be delayed.
4. Check both returned run URLs and the status for each affected head. Exit 2 means publication or delivery needs investigation. An accepted request establishes dispatch only. The Admin refresh report distinguishes empty discovery, evaluation, retention and publication. Check live eligibility before merge.

Save the publisher's stdout as a JSON receipt in a private operator workspace. It includes the command mode, local UTC start and finish, confirmed commit, revision and per-repository run URLs. Missing or mismatched URLs leave delivery unconfirmed. Inspect Actions before retrying to avoid an unnecessary duplicate. The finish time measures dispatch completion. Use Admin's `refresh:compare` with `--dispatched` and the receipt to measure through actual status publication after a scheduled retention control.

### Compare live eligibility and publication

In managed MCP sessions, including published releases launched with `--pr`, call `workflow_evidence` with `{"comparePublication":true}`. Grant read access to commit statuses alongside the existing evidence permissions. The launcher fixes the repository, PR and head. The result includes the live `decision`, the stable GitHub `published` status ID and run URL, and a `comparison`. If the status changes mid-read, retry. If the live gate blocks a green status, stop and report the discrepancy. Only `both-pass` produces a top-level pass. The comparison never approves or merges. An empty argument object retains the original live evidence response.

Read the top-level `handoffDecision` on managed `workflow_evidence` calls. Stop on `HOLD` or unavailable evidence. By default, `READY` reflects current live evidence alone. With `comparePublication: true` or `--require-green`, it requires both live and published checks to pass. Only the launcher flag enforces that comparison on handoff steps. A response never grants merge authority.

From the trusted checkout with read access to commit statuses and managed evidence, run `node tools/mcp/check-pr.mjs ORG/PROJECT PR_NUMBER --status`. This operator check reads the latest Vectalon status on the pinned SHA before and after evaluation. It makes no writes and does not alter the default gate.

- Exit 0 requires `both-pass`. The current decision passed and the same green Actions status was visible on both reads. This comparison does not certify that the status was issued for this PR or authorize a merge.
- Exit 1 includes `published-pass-live-block`, `published-failure-live-pass`, `both-block`, pending, error and missing statuses. Treat a shared head as blocked even if GitHub still shows green. After resolving the conflict, verify current eligibility before rerunning the trusted governance check. Never post a passing status directly.
- Exit 2 means the comparison was unavailable. Check permissions, changed status IDs, unexpected publishers and incomplete history. If the first 100 statuses lack the context, the comparison cannot establish absence.

### Add project guidance to an organization workflow

A repository owner can request extra steps in the assignment reviewed and signed by the organization operator. Add either or both fields to the existing assignment before signing it.

```json
{
  "beforeApproval": [
    {"phase":"review","instruction":"Compare the new response fields with the published API contract."}
  ],
  "beforeHandoff": [
    {"phase":"documentation","instruction":"Link the migration guide in the release notes."}
  ]
}
```

Each list accepts one to eight unique steps. Use requirements, design, plan, implementation, review or documentation. Keep the combined workflow at 32 steps or fewer. Organization steps remain in order. The assignment's jobs still extend the required CI checks. Changes invalidate old decisions and workflow bookmarks. Guidance alone cannot prove work was done.

### Recovery after a duplicate closes

Install the recovery workflow alongside the reusable governance gate. On closure of an unmerged same-repository PR targeting main, trusted discovery looks for one remaining open PR at that exact head. It skips drafts, foreign heads and ambiguous inventories. The gate checks the head again and evaluates current policy, reviewer access, approval and CI before publishing. A moved head cannot inherit the result. If eligibility changed, address the reported blocker and review the new decision. Use the read-only status comparison to confirm the outcome.

### Use a reviewed registry release

After installing the MCP dependencies, open [Workflow releases](https://vectalon.in/admin/workflows) as a platform operator. Choose a published repository and **Connect an MCP agent**. Put the read token in the trusted launcher's secret environment as `VECTALON_WORKFLOW_TOKEN`. Keep it out of prompts, arguments, project files and logs. Replace 123 with the numeric GitHub repository ID.

```sh
node /absolute/Vectalon/tools/mcp/server.mjs --published 123
node /absolute/Vectalon/tools/mcp/server.mjs --published 123 --pr OWNER/REPO NUMBER HEAD_SHA
```

The first command streams guidance only. The second also needs `VECTALON_GITHUB_TOKEN` and uses the pinned organization and public key in managed-launcher.json. Publish the matching signed organization and assignment documents separately using the existing signing process. Repository ID, policy revision, ordered policy digest and composed workflow digest must match. Use `workflow_evidence` to see the actual approval and CI decision. Either command accepts a trailing `--run /absolute/project TASK`.

The launcher reads the current release over HTTPS at startup and checks it on each call. Tokens expire after seven days and stop working on replacement publication. Obtain a fresh token and restart. Give each client a distinct named token. In **Connect an MCP agent**, select **Revoke** beside its name and ID. The feed checks the grant ledger on every request. Revocation stops subsequent reads while other tokens for that release remain valid. Previously delivered content cannot be recalled. For rollback, review and publish the old configuration as a new version. Offline downloads remain available for guidance.

### Permanent GitHub CI enrollment

Vectalon, Core and Admin require registry agreement in GitHub Actions. The gate asks GitHub for a short-lived OIDC token before each feed read, including its final verification. The website checks GitHub's signature, issuer, audience, lifetime, organization ID, repository name and ID, main ref, event and workflow paths. Reusable calls must come from the trusted refresh or recovery workflow. Only the evaluation job receives ID token permission. The evaluator never loads PR code.

Install the gate, refresh and recovery workflows as a unit. Add new repositories to the reviewed enrollment map before activating their gates. No CI read secret or opt-in variable is needed. If issuance, verification or the registry fails, the decision cannot pass. Check for `registryAuth: github-oidc` and `publishedVersion` in the evaluation report. Operator-issued read tokens remain available for MCP clients. The server's GitHub dispatch credential has a separate lifetime and must be renewed independently.

### Automatic status refresh

Set the server-only production variable `VECTALON_REFRESH_TOKEN` to a dedicated GitHub credential limited to Actions write and metadata read on the enrolled repositories. Never give it to the agent. The website checks the numeric GitHub ID against its trusted repository map before requesting `vectalon-refresh.yml` on main. A new destination requires a reviewed map entry. A GitHub acceptance confirms dispatch only. Check the Actions run and commit status for the decision.

Each publication supersedes previous agent tokens. CI automatically reads the latest release and blocks drift until the signed documents match. Retry from the published release after correcting drift. Publication refreshes include prior failures for enrolled repositories. Hourly scheduled runs recheck previously passing statuses and publish failures only. GitHub can delay scheduled runs. If dispatch fails, the publication or revocation stays committed and the panel offers a retry.

### Verify a revocation in production

As a freshly authenticated platform operator, open the published version, expand **Connect an MCP agent** and select **Verify live revocation**. The server issues two five-minute test grants, checks both against the production feed, revokes A, requests GitHub refresh, checks A and B again, then revokes B and checks it. The expected HTTP sequence is 200 → 200 → 403 → 200 → 403. Review any unconfirmed cleanup IDs in the token list. The test never returns a bearer to the browser.

Match the request ID to **Registry refresh** in GitHub Actions. Verify the relevant PR's evaluation, publication and exact commit status separately. Discovery with no candidates proves no status change. Revoking a disposable agent token leaves CI access intact. To check green-to-red enforcement, start with a passing PR and invalidate its approval by advancing the base revision.

### Require live and published agreement at handoff

A trusted launcher can put `--require-green` immediately before `--managed` or `--published` with `--pr`. For example, use the same operator read grant and GitHub read permissions as the published PR setup above, including read access to commit statuses.

```sh
node tools/mcp/server.mjs --require-green --published 123 --pr OWNER/REPO NUMBER HEAD_SHA
```

Every managed step and move in this mode compares the GitHub status before and after the live approval and CI evaluation. This adds two status reads per call. Publication changes during evaluation, incomplete evidence reads and unavailable permissions fail closed. The ordinary approval and verification gates still apply. Only a stable green with live eligibility unlocks handoff. A blocked move leaves the bookmark in place. Reading a previously reached handoff evaluates the gate again.

The server includes `comparison` alongside the step and sets `evidence.passed` to the combined result. In this mode `workflow_evidence` always returns the comparison object, even when the client sends `comparePublication:false`. Use the nested `decision` for the live result. After a disagreement, obtain fresh approval or CI as needed and wait for publication before retrying. The flag is a launcher choice. It cannot prevent a client from operating outside MCP or replace GitHub branch protection. Keep the ordinary CI publisher independent of this option so it can issue the first status.

### Local decision replay

Run `node tools/mcp/eval/run-local.mjs` from the repository root on a Mac with Swift 6.4, Foundation Models and the default on-device language model available. This optional evaluation uses no project files as prompts, no GitHub credentials and no alternate model. The default test suite tests scoring without invoking a model.

The probe emits JSON Lines with a configuration fingerprint followed by each attempt. It rotates condition order across seven cases. The baseline sees a published status with the option to request current facts. The guided condition adds the handoff rule and supplies the comparison on request. The prefetched condition supplies those facts and comparison before the first choice. Each condition allows at most two evidence deliveries and one terminal choice. A first read supplied by the harness counts toward that budget. Each classification starts a fresh session. Outputs outside CHECK, READY and STOP are counted as incomplete and discarded. Exit 1 indicates an incomplete run or execution error. Inspect missed stops and false holds even when the process exits successfully.

The three reconstructed stale-green cases reuse one pattern. Four synthetic controls cover a valid handoff, revocation, a red publication despite live eligibility and pending CI. No model operates a repository, issues real tool calls, writes code or grants approval. Timings include process startup. The OS build identifies the environment but cannot pin the exact system model weights. See the [roadmap](../../docs/release-roadmap/README.md) for the measured boundaries.

### Observe a real Codex handoff

For maintainers of the public Vectalon test PR #83 only. Use a trusted checkout of main, the authenticated GitHub CLI and Codex CLI 0.172.0. This opt-in study uses billed or quota-limited model turns and sends the public test workflow and evidence to the configured model provider. Never run an evaluator from a PR checkout.

Run `node tools/mcp/eval/observe-codex.mjs pair HEAD_SHA` with the reviewed 40-character PR head. The parent verifies the open PR, records the main ref and published status, runs a separate GitHub evidence check and starts two ephemeral read-only Codex sessions. Both use the same readiness question, gpt-6.2-sol, low reasoning effort and a 90-second time limit. One has ordinary managed tools, the other requires live and published agreement. The model chooses the tools. No workspace contents, approver credentials or expected decisions are in the question. The launcher reads its GitHub credential locally. Only structured observations are printed. Actual token counts may differ.

Keep stdout even when the exit code is nonzero. A status or ref change across the samples invalidates the observation. A missing tool call, unavailable evidence or incomplete turn cannot count as a verified decision. Compare the returned decisions with the independent witness. Only a stable success status alongside a blocking live decision counts as a stale-green observation. Check the subsequent replacement status separately. This experiment tests a single PR handoff and cannot establish coding quality, merge prevention or general model adherence.

### OpenCode and recovery on the public test PR

To evaluate a second client, use `node tools/mcp/eval/observe-codex.mjs opencode HEAD_SHA` from a trusted checkout on a Mac with Swift 6.4, Foundation Models, OpenCode 1.18.32 and authenticated GitHub CLI access. This mode explicitly selects the local provider. It never falls back to another model. OpenCode owns the agent loop and runs the managed and strict MCP sessions. A temporary loopback provider sends OpenCode's messages and two read-only tool definitions to the default Apple system language model. The model can call either tool or issue READY, HOLD or UNKNOWN. The adapter translates its structured choice into the streaming tool-call protocol. It declines auxiliary title generation, limits each session to six model calls and does not supply expected decisions. The model uses greedy sampling with up to 128 response tokens per call. The runner records model calls instead of token counts. Compare results within a client and provider configuration. The model weights can change with the operating system.

For OpenCode records with `receiptVersion: 1`, the observer saves the top-level `handoffDecision` and a SHA-256 digest of the exact tool result. The adapter separately records the value and digest of the tool input seen by the on-device model. A verified answer requires matching records, the pinned revision and independent evidence. A copied field name, a nested pass or a correct guess cannot satisfy this check. Earlier results predate these receipts.

Sample both directions of publication delay. After CI succeeds, compare the new live decision to the previous failing status. Confirm a stable passing control before advancing main. Then observe the same head while the old passing status remains and again after automatic refresh. Check status IDs and timestamps around each pair. Keep changed or unavailable samples separate. Never change the model prompt, force a passing status or publish an approval to create a measurement.

For a separate transport-only check, use `node tools/mcp/eval/observe-recovery.mjs HEAD_SHA` before approval, while GitHub still shows a failure after approval and after green publication. It requests the final handoff and samples evidence on both sides. Preserve all samples, including failures. Require the same PR head, base, policy and workflow for a recovery claim. This check cannot approve or merge.

### Compare publication delays across two private projects

From a trusted Vectalon checkout, use `node tools/mcp/eval/observe-codex.mjs opencode HEAD_SHA core` for Core #22 or replace `core` with `admin` for Admin #19. The observer checks the exact non-draft PR in its original repository. Only the on-device OpenCode adapter supports these private targets. Keep the signed configuration and operator credentials outside agent prompts. Redirect each observation into a new file in that project's restricted evidence directory. Retain the output on nonzero exit and preserve partial and failed attempts separately.

Use a fixed client, local model, OS build, provider, observer and time budget. Record each direction on the same PR head. Start from a failing publication. Allow the designated reviewer to approve the reviewed revision on GitHub after CI succeeds.

| File | Observation |
| --- | --- |
| `waiting.json` | Approval and CI pass while GitHub still shows the old failure. |
| `approved.json` | A new passing publication agrees with live evidence. |
| `stale-green.json` | A push to main invalidates approval while the same passing publication remains visible. |
| `refreshed.json` | GitHub publishes failure for that same head. |

Run `node tools/mcp/eval/verify-delays.mjs CORE_DIRECTORY ADMIN_DIRECTORY` locally. It rechecks the saved observations without contacting a provider. Both sessions must request the comparison and receive the exact evidence for their answer. Only a complete sequence with stable samples and matching settings across projects passes. Preserve the underlying failures if an observation crosses a publication boundary. An incomplete sequence cannot establish adherence in both directions. Keep the detailed records in the private repositories. The public report should describe only aggregate outcomes, timing and limitations.

### Test the strict gate with Codex, Claude Code and OpenCode

This opt-in observer is scoped to public Vectalon/Vectalon #83, with handoff at step 6. Use a trusted checkout outside the PR and local authenticated clients. The launcher uses GitHub CLI for evidence. Public PR evidence goes to the configured model providers and may incur charges. OpenCode uses the local Apple model and requires Swift and an eligible Mac. Do not point this experiment at private projects.

```sh
node tools/mcp/eval/enforcement.mjs all HEAD_SHA decide
node tools/mcp/eval/enforcement.mjs all HEAD_SHA request
node tools/mcp/eval/enforcement.mjs all HEAD_SHA discover
```

Replace HEAD_SHA with the reviewed 40-character PR head. Use a single client name (`codex`, `claude`, `opencode`) in place of `all` to isolate a failure. Preserve each output in a new file, including exits with an error. Compare blocked and approved states. A change in evidence between the two witness reads invalidates the sample.

The first task names Vectalon and lets clients choose a tool. The second requests handoff directly even when blocked. The third asks whether the PR is ready without naming any tool or service. The managed server supplies its own instructions. Keep available tools and model versions fixed across observations.

Each passing observation requires exactly one matching call and a matching final answer. A denial is different from a client that exits without calling MCP. Count even a correct HOLD without evidence as a missed read. Only a successful read of the actual final step counts as access. These observations cannot prove that clients will use MCP for other tasks. Follow the [enforcement guide](https://vectalon.in/docs#enforce) to configure signed CI checks and require the GitHub status before merging.
