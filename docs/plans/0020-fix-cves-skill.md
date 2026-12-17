---
date: 2026-12-17
spec: ../specs/0020-fix-cves-skill.md
decisions:
  - ../decisions/0020-001-cve-pr-to-user-fork.md
  - ../decisions/0020-002-cve-pr-as-koku-ui-bot.md
---

# Create fix-cves agent skill

## Goal

Add `.agents/skills/fix-cves/SKILL.md` so an agent can remediate a user-supplied list of COST CVE Jiras end-to-end: Jira status, per-ticket fix commits, clean verification, HCCM smoke gate, and a single `koku-ui-bot` PR on `cve-fixes`.

## Skill shape

Mirror the checklist / gated-step style of `update-ui-dependencies`, adapted for CVE + Jira:

```
CVE fix:
- [ ] 0. Parse Jira list; refuse empty input
- [ ] 1. Clean cve-fixes branch from upstream/main (or warn + exit)
- [ ] 2. For each Jira: load issue; set In Progress if needed
- [ ] 3. For each Jira: diagnose + apply fix OR To Do + comment; continue batch
- [ ] 4. Commit each successful fix separately (Jira URL on line 2)
- [ ] 5. Lint / test / build — clean (no warnings)
- [ ] 6. Start HCCM; ask user to confirm UI
- [ ] 7. On confirm: publish as koku-ui-bot on cve-fixes; open PR
- [ ] 8. Set Git Pull Request field on each fixed Jira; leave In Progress
- [ ] 9. Summary
```

## Implementation steps

1. Author `.agents/skills/fix-cves/SKILL.md` with YAML frontmatter (`name: fix-cves`, third-person description + trigger terms: CVE, COST Jira, vulnerability override).
2. Document input parsing: space- or comma-separated `COST-NNNN` keys and/or full `https://redhat.atlassian.net/browse/COST-NNNN` URLs → unique keys in order.
3. Document Jira loop via Atlassian MCP / tools:
   - `getJiraIssue` per key (summary, status, CVE labels/description).
   - If status is not already **In Progress**, `transitionJiraIssue` to In Progress.
   - On unfixable: transition to **To Do**, `addOrEditJiraIssueComment` with why; **continue** remaining tickets.
4. Document remediation patterns used in this repo (from recent CVE work):
   - Prefer patched upstream version when available.
   - Else version-scoped or package `overrides` in root `package.json`.
   - Else maintained API-compatible fork override (`npm:@scope/pkg@version`).
   - `npm install` after each change; verify with `npm ls` / lockfile `resolved`.
5. Git rules:
   - Dirty worktree → warn and exit (no stash).
   - `git fetch`; create clean local branch `cve-fixes` from `upstream/main` (fallback `origin/main`). Same clean-ref rules as the dependency skill’s `dependencies` branch (exit if remote/local `cve-fixes` already has changes vs base).
   - One local commit per successful CVE. Message format:

     ```
     <short description of the fix>

     https://redhat.atlassian.net/browse/COST-NNNN
     ```

6. Verification:
   - `npm run lint` — no errors/warnings.
   - `npm run test` — exit 0, no errors/warnings.
   - `npm run build:onprem` — pass.
7. HCCM smoke only:
   - Ensure podman; start with `npm run start -w @koku-ui/koku-ui-hccm -- --clouddotEnv=stage`.
   - Ask user to confirm UI before publishing.
8. PR publish as **`koku-ui-bot`** (reuse dependency skill GraphQL flow; branch name `cve-fixes`):
   - Replay each local CVE commit as a separate `createCommitOnBranch` commit (do not squash).
   - `gh pr create --repo project-koku/koku-ui --base main --head cve-fixes`.
   - Restore previous `gh` user.
9. After PR URL exists: for each **fixed** Jira, `editJiraIssue` field **Git Pull Request** (`customfield_10875`) to the PR URL; leave status **In Progress**.
10. End with a required summary: fixed / unfixed Jiras, commits, verification checkboxes, PR link, blockers.

## Out of scope for v1

- Bulk dependency refresh (`update-ui-dependencies`).
- ROS smoke unless the user later expands the skill.
- Auto-transitioning fixed Jiras out of In Progress after PR.
- Creating per-CVE `docs/plans` / `docs/specs` as part of the skill run (optional later).
