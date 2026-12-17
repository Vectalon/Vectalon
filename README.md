# Vectalon

**Bring your agent. Configure your workflow.**

Vectalon is an MCP-first platform for configurable software development lifecycles (SDLC). Give an existing coding agent the team’s workflow without adding a language SDK to the project. A workflow can describe an Angular UI, JavaScript package, TypeScript service, Swift app, Ruby library or another repository.

## Managed workflows

[Managed mode](tools/mcp/README.md#managed-workflows) checks a signed organization workflow, repository-specific jobs and an authenticated owner decision for the current PR. The MCP server gates progression. GitHub merge protection is configured separately.

## Try the local MCP preview

Run `npm ci --prefix tools/mcp --ignore-scripts` from this checkout with Node 22+. Follow the [connection guide](tools/mcp/README.md) to select a workflow file and request `workflow_step` from a stdio MCP client. The agent sees the requested phase, instructions, checks and next position. Approval, command execution and verification remain independent.

The [browser builder](https://vectalon.in/demo) exports workflow JSON and an optional team minimum. Pin a reviewed policy in the client launcher to reject missing or reordered required phases and omitted check labels at startup. [Setup and limits](tools/mcp/README.md#local-team-minimum).

See the [canonical roadmap](docs/release-roadmap/README.md) for organization rules, trusted evidence and the Code Mode evaluation.

## Workflows

Choose a feature, bug fix, documentation or review template. Order the phases, write instructions and select check labels. Use a separately reviewed team minimum to require phases and check names. The server checks the configuration, not the quality of the work.

To resume a task, append `--run /absolute/project issue-42` to the server arguments. This opt-in mode binds a local bookmark to the checkout, commit, task, workflow and policy. [Resume instructions and limits](tools/mcp/README.md#resume-a-local-task).

For a read-only GitHub observation, pin a PR, head SHA, check provider and reviewer in the launcher. The optional [evidence tool](tools/mcp/README.md#inspect-a-github-pull-request) reports scoped statuses without posting to GitHub or changing workflow progress.

## Verify locally

```sh
npm test --prefix tools/mcp
# Optional transport test with the Codex CLI installed, no model turn
node tools/mcp/codex-smoke.mjs
```

[Verification results](https://vectalon.in/benchmarks) distinguish protocol tests from actual model performance. Never put sensitive data into a workflow that your client may share with a model.

## License

See [Business Source License 1.1](LICENSE) for the additional use grant and commercial restrictions. The change date for this version is <!-- product-fact:license-change-date -->2030-08-06<!-- /product-fact -->. Contact vectalon@gmail.com for licensing inquiries.

<details>
<summary>Archived package facts for release validation</summary>

These describe a separate historical package. They do not apply to the workflow server or represent current offers.

Current RN release: <!-- product-fact:rn-version -->0.22.5<!-- /product-fact --> ·
benchmark scenarios: <!-- product-fact:benchmark-scenarios -->43<!-- /product-fact --> ·
deterministic agents: <!-- product-fact:deterministic-commands -->44<!-- /product-fact --> ·
MCP tools: <!-- product-fact:mcp-tools -->64<!-- /product-fact -->

Historical Individual price <!-- product-fact:individual-price -->$19<!-- /product-fact --> ·
historical Team price <!-- product-fact:team-price -->$49<!-- /product-fact -->

</details>
