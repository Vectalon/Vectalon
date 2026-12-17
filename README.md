# Vectalon

**Bring your agent. Configure your workflow.**

Vectalon is an MCP-first platform for configurable software development lifecycles (SDLC). Give an existing coding agent the team’s workflow without adding a language SDK to the project. A workflow can describe an Angular UI, JavaScript package, TypeScript service, Swift app, Ruby library or another repository.

## Try the local MCP preview

Run `npm ci --prefix tools/mcp --ignore-scripts` from this checkout with Node 22+. Follow the [connection guide](tools/mcp/README.md) to select a workflow file and request `workflow_step` from a stdio MCP client. The agent sees the requested phase, instructions, checks and next position. Approval, command execution and verification remain independent.

The [browser builder](https://vectalon.in/demo) exports workflow JSON and an optional team minimum. Pin a reviewed policy in the client launcher to reject missing or reordered required phases and omitted check labels at startup. [Setup and limits](tools/mcp/README.md#local-team-minimum).

See the [canonical roadmap](docs/release-roadmap/README.md) for organization rules, trusted evidence and the Code Mode evaluation.

## Existing release reference

The following release facts apply only to the existing SDK. They do not describe MCP preview coverage.

Current RN release: <!-- product-fact:rn-version -->0.22.5<!-- /product-fact --> ·
benchmark scenarios: <!-- product-fact:benchmark-scenarios -->43<!-- /product-fact --> ·
deterministic agents: <!-- product-fact:deterministic-commands -->44<!-- /product-fact --> ·
MCP tools: <!-- product-fact:mcp-tools -->64<!-- /product-fact -->

[![BSL License](https://img.shields.io/badge/license-BSL--1.1-blue.svg)](LICENSE)
[![npm version](https://img.shields.io/npm/v/@vectalon-dev/rn)](https://www.npmjs.com/package/@vectalon-dev/rn)

---

## License

Vectalon is licensed under the **Business Source License 1.1 (BSL-1.1)**.

- **Free for:** Personal use, education, open source, and commercial teams with ≤3 developers
- **Paid for:** Commercial teams with >3 developers (starting at $19/dev/mo)
- **Becomes MIT:** On <!-- product-fact:license-change-date -->2030-08-06<!-- /product-fact -->, this version will automatically convert to the MIT license

See [LICENSE](LICENSE) for full terms.

The VS Code extension under `packages/rn/extension` is a separate, thin client
licensed under MIT. The React Native CLI, its bundled core runtime, and the
remainder of this repository stay under BSL-1.1.

---

## Monorepo Structure

```
vectalon/
├── tools/mcp/            # Local workflow server for MCP agents
├── apps/
│   └── website/          # vectalon.in landing page
├── packages/
│   ├── core/             # @vectalon-dev/core — auth, licensing, telemetry, platform interfaces
│   ├── rn/               # @vectalon-dev/rn — React Native tools
│   ├── ios/              # @vectalon-dev/ios — iOS / Swift (inactive scaffold)
│   ├── android/          # @vectalon-dev/android — Android / Kotlin (inactive scaffold)
│   └── python/           # @vectalon-dev/python — Python / AI (inactive scaffold)
└── ...
```

---

## CI/CD & Publishing (GitHub Actions)

### Required Secrets

Go to **Settings → Secrets and variables → Actions** and add:

| Secret | How to get it |
|---|---|
| `NPM_TOKEN` | [npmjs.com](https://www.npmjs.com) → Access Tokens → Generate new **Automation** token |
| `CODECOV_TOKEN` | [codecov.io](https://codecov.io) → Your repo → Settings → Token |

### Workflows

| Workflow | Trigger | What it does |
|---|---|---|
| **CI** | Push to `main` | Full build + test + lint + typecheck + extension checks + benchmark |
| **PR** | Pull request | Fast validation: typecheck → lint → build → test |
| **Publish** | Push to `main` with `[publish-*]` tag **or** manual (`workflow_dispatch`) | Build → test → lint → publish to npm → create Git tag |

### How to Publish a New Version (Auto-Publish on Push)

**⚠️ IMPORTANT: npm never allows republishing the same version. Always bump first.**

`@vectalon-dev/rn` is the only independently published npm package. Its build
bundles the private `@vectalon-dev/core` runtime into the package, so core is
not published separately. Add `[publish-rn]` to the release commit message to
start the guarded npm + VS Code Marketplace release.

```bash
# 1. Bump the RN package version and add its CHANGELOG entry
cd packages/rn && npm version patch --no-git-tag-version

# 2. Commit with the publish tag
git add package.json CHANGELOG.md ../../pnpm-lock.yaml
git commit -m "chore(release): publish rn [publish-rn]" && git push

# 3. The release workflow runs the benchmark, build, test, lint, and typecheck gates
# 4. It publishes @vectalon-dev/rn and the matching-version VS Code extension
# 5. It creates a Git tag and GitHub Release: rn-vX.X.X-core-vX.X.X
```

The committed VS Code extension manifest remains at its `0.1.0` baseline by
design. During a release, `scripts/publish-vsce.js` rewrites the packaged
extension to the RN package version without dirtying the checkout.

### Manual Publish (Fallback)

If you forget the commit tag, use the GitHub UI:

1. Go to **Actions → Publish Packages → Run workflow**
2. Select `@vectalon-dev/rn`
3. Click **Run workflow**

For an emergency local npm publish (CI is preferred):

```bash
pnpm publish:rn
```

---

## Existing package setup

### React Native

```bash
npx --package @vectalon-dev/rn vectalon init    # Scan project, build context
npx --package @vectalon-dev/rn vectalon serve   # Start MCP server for agents
```

### Verify the complete React Native command surface locally

From this repository, build the package and run every command against ten
different React Native/Expo fixture configurations, including real local-model
inference and guardrail/adherence scoring:

```bash
pnpm --filter @vectalon-dev/rn build
node packages/rn/bin/rn-vectalon.js --experimental smoke . --matrix --full --model local --timeout 180000 --open
```

Reports are written to `.vectalon/demo-matrix/report.{json,log,html}` and the
model benchmark to `.vectalon/demo-matrix/model-local-benchmark.json`. See the
[RN post-release verification guide](packages/rn/README.md#post-release-verification-vectalon-smoke)
for model setup, focused reruns, and result interpretation.

### Free — $0
- Commercial use for individuals and teams of up to 3 developers under the BSL grant
- Project setup, inspection, diagnostics, basic policy checks, and guardrails
- Local benchmarks, smoke tests, evaluation reports, and support reports
- Experimental capabilities require `--experimental` and are not part of a paid promise

### Individual — <!-- product-fact:individual-price -->$19<!-- /product-fact -->/developer/month
- Commercial-use license for Vectalon React Native for one developer
- Everything in Free
- Experimental upgrade, CI, bundle, profile, sandbox, render, and visual-regression workflows require explicit opt-in
- Qualified feature-workflow beta access; model workflows remain experimental and require review

### Team — <!-- product-fact:team-price -->$49<!-- /product-fact -->/developer/month
- Commercial-use license for Vectalon React Native for the purchased developer quantity
- Everything in Individual
- Experimental Team Brain, local shared knowledge, Git-backed sync, and shared team policies
- Experimental capabilities require explicit opt-in and are not qualified paid outcomes
- No tier-wide 50-seat cap; each developer requires a purchased seat

Plans are cumulative and currently cover the React Native harness only. A paid
license never bypasses explicit experimental opt-in, availability checks, or
human review of generated changes. Planned SDKs are not silently included.

See your current plan and what each tier unlocks with `npx --package @vectalon-dev/rn vectalon plan`, and
the engineering outcomes your reports produce with `npx --package @vectalon-dev/rn vectalon outcomes`.

---

## Contributing

By contributing to Vectalon, you agree that your contributions will be licensed under BSL-1.1.

See [CONTRIBUTING.md](packages/rn/CONTRIBUTING.md) for guidelines.

---

## More Information

- [Website](https://vectalon.in)
- [Documentation](https://vectalon.in/docs)
- [Pricing](https://vectalon.in/pricing)
- [Changelog](packages/rn/CHANGELOG.md)

---

© 2026 Vectalon. All rights reserved.
