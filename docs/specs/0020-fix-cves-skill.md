---
date: 2026-12-17
plan: ../plans/0020-fix-cves-skill.md
---

# CVE fix agent skill

## Context

CVE work in this monorepo is usually a dependency override or bump tracked by COST Jiras (see recent `uri-js` and `ws` overrides). Today that workflow is manual: read tickets, set Jira status, patch `package.json` / lockfile, verify, and open a PR. The existing `update-ui-dependencies` skill covers bulk minor bumps as `koku-ui-bot`, not a Jira-driven per-CVE remediation loop.

## Requirements

- A project skill under `.agents/skills` that agents run when the user supplies one or more COST CVE Jiras (keys or browse URLs).
- Parse space- or comma-separated input into issue keys; load each issue; transition to **In Progress** when not already there.
- Attempt a fix per ticket (typically npm override / version bump / fork override following repo patterns). If a CVE cannot be fixed, set status to **To Do**, comment with the reason, and continue the remaining tickets.
- Start from a clean `cve-fixes` branch based on `upstream/main` (fallback `origin/main`).
- One GitHub PR may cover every successful fix; each fix is its own commit. Commit body line 2 is the Jira browse URL.
- After successful fixes: lint/test/build with clean output (no warnings), start HCCM for manual UI confirmation, then publish as `koku-ui-bot` on `cve-fixes`.
- After the PR exists, leave fixed Jiras **In Progress** and set the **Git Pull Request** field (`customfield_10875`) to the PR URL.

## Considered options

- Extend `update-ui-dependencies` to also handle CVE Jiras
- New dedicated `fix-cves` skill with a Jira-driven loop and bot-authored PR
- Publish CVE PRs as `koku-ui-bot` vs push to the user’s `origin` fork
- Smoke HCCM only vs HCCM and ROS

## Outcome

**Add a new `.agents/skills/fix-cves` skill.** It owns the Jira list → In Progress → per-CVE fix/commit → verify → HCCM smoke → `koku-ui-bot` PR on `cve-fixes` → write the PR URL into each fixed ticket’s **Git Pull Request** field. Dependency bulk updates stay in `update-ui-dependencies`. Manual smoke is HCCM only unless the user later expands the skill.
