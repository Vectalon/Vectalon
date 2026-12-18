# Verify approval invalidation after a base change

1. Keep a same-repository PR open against main. Check that its owner approval, required jobs and published Vectalon status pass. Save the PR number, base, head and gate run URL.
2. Merge a different approved PR to main without updating the first PR branch. Wait for the refresh workflow to publish its result.
3. From a trusted Vectalon checkout with MCP dependencies installed and GitHub CLI authenticated, run `node tools/mcp/audit-refresh.mjs OWNER/REPO PR_NUMBER`. Compare the head with the original and verify the base changed. Inspect the linked workflow log for the exact PR and stale decision.
4. Update the PR branch and wait for fresh CI. Obtain a new owner approval for the changed revision.

The command reads GitHub only. Exit 0 means it observed adjacent passing and failing GitHub Actions statuses on the same head, a refresh push on the current base, and a stale owner decision. Inspect the run log to establish causality. Statuses belong to commits and can be shared between PRs. Exit 1 means the transition was not observed. Exit 2 means evidence was unavailable. Only the latest 100 statuses are considered. Later evaluations can replace the relevant pair.
