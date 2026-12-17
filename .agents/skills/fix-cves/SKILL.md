---
name: fix-cves
description: >
  Fix COST CVE Jiras in koku-ui: parse a space/comma-separated list of issue
  keys or browse URLs, set In Progress, apply per-ticket dependency overrides
  or bumps with one commit each, mark unfixable tickets To Do with a comment,
  lint/test/build clean, smoke HCCM, then open a GitHub PR as koku-ui-bot on
  cve-fixes and write the PR URL into each fixed ticket’s Git Pull Request
  field. Use when the user asks to fix CVEs, remediate vulnerability Jiras,
  or process a list of COST-NNNN security tickets in this monorepo.
---

# Fix CVEs (koku-ui)

When the user supplies CVE Jiras (or says **fix CVEs** / similar) in this workspace, run this workflow on **koku-ui**. Do not mix with `update-ui-dependencies` in the same invocation.

## Checklist

Copy and track:

```
CVE fix:
- [ ] 0. Parse Jira list (keys and/or browse URLs)
- [ ] 1. Clean cve-fixes branch (or warn + exit)
- [ ] 2. For each Jira: load; set In Progress if needed
- [ ] 3. For each Jira: fix + local commit OR To Do + comment; continue
- [ ] 4. Lint (clean — no errors or warnings)
- [ ] 5. Test (clean — no errors or warnings)
- [ ] 6. Build (build:onprem)
- [ ] 7. Ensure podman running
- [ ] 8. Start HCCM (non-interactive) + manual smoke
- [ ] 9. Ask user; if yes — publish as koku-ui-bot, open PR, set Git Pull Request; restore gh user
- [ ] 10. Summary
```

## Step 0: Parse input

Accept a space- and/or comma-separated list of:

- Full URLs: `https://redhat.atlassian.net/browse/COST-8726`
- Keys: `COST-8726`

Extract keys with `/COST-\d+/i`, dedupe **preserving order**, uppercase the project key (`COST-8726`). Refuse empty input.

Record Atlassian `cloudId` once (`getAccessibleAtlassianResources` — typically `redhat.atlassian.net`).

## Step 1: Clean `cve-fixes` branch

Do this **before** any dependency or package edits. Base branch is `upstream/main` (fallback: `origin/main` if `upstream` is missing).

1. Record the current branch name, the active GitHub CLI user (`gh auth status` — account with `Active account: true`), and **`BASE_SHA`** (`git rev-parse upstream/main` after fetch).
2. If the working tree is dirty (`git status --porcelain` non-empty):
   - **Warn the user** that the worktree has uncommitted changes.
   - **Exit the skill** — do not stash, reset, or continue.
3. `git fetch` remotes that exist (`upstream`, `origin`).
4. Inspect local and remote `cve-fixes` (e.g. `cve-fixes`, `origin/cve-fixes`, `upstream/cve-fixes`):
   - If any such ref **exists and contains changes** relative to the base tip — meaning it points at a different commit than base, or `git log base..cve-fixes` is non-empty — **warn the user** (name which refs) and **exit**. Do not delete or overwrite those refs.
   - Only a missing branch, or a branch that already equals the base tip, is OK.
5. Create or reset a **clean** local branch from base:

```bash
git checkout -B cve-fixes upstream/main
BASE_SHA=$(git rev-parse HEAD)  # record for Step 9
```

(Use `origin/main` if there is no `upstream`.)

## Step 2–3: Per-Jira loop

For **each** key in order. Failures on one ticket must **not** stop the rest.

### 2a. Load and start

1. `getJiraIssue` for the key (need summary, status, labels, description, CVE ID / package hints from custom fields when present).
2. If status name is not already **In Progress** (case-insensitive match on the display name), `transitionJiraIssue` to **In Progress**. Discover transition ids via available transition tools / discover when needed; match by transition name, not a hardcoded id.
3. Note the browse URL: `https://redhat.atlassian.net/browse/<KEY>`.

### 3a. Diagnose and fix

Identify the vulnerable package and fixed version from the Jira (summary, description, labels like `CVE-…`, Upstream Affected Component). Prefer repo patterns from recent CVE work:

1. **Patched upstream version** available → bump or add version-scoped / package `overrides` in root `package.json`.
2. **No official patch** but a maintained API-compatible fork → override form `npm:@scope/pkg@version` (see uri-js / `@wraith-ops/uri-js`).
3. Prefer **version-scoped overrides** when multiple majors are in the tree (e.g. `"ws@7": "7.5.15"`, `"ws@8": "8.23.2"`).
4. After `package.json` changes: `npm install`; verify with `npm ls <pkg>` and lockfile `resolved` entries.

Keep each ticket’s file changes isolated in its own commit (below). Do not fold two CVEs into one commit even if they touch the same files — finish and commit the first before starting the second.

### 3b. Unfixable

If you cannot produce a safe fix (no patched release, no viable fork, override would break the tree, package not in this repo, etc.):

1. Revert any partial edits for that ticket (leave the branch at the last good commit).
2. `transitionJiraIssue` to **To Do**.
3. `addOrEditJiraIssueComment` explaining **why** it could not be fixed (be specific).
4. Record it under unfixed in the summary.
5. **Continue** with the next Jira.

### 3c. Local commit (successful fix only)

Stage only that CVE’s files. Commit with:

```text
<short description of the fix>

https://redhat.atlassian.net/browse/COST-NNNN
```

Example headline: `fix(cve): override ws@7/@8 for CVE-2026-140009`.

These local commits are for verification and for replaying as bot commits in Step 9. Do **not** push yet.

If **no** Jira was fixed after the loop, skip Steps 4–9 publish; still summarize unfixed tickets.

## Steps 4–6: Lint, test, build

Same bar as `update-ui-dependencies`:

```bash
npm run lint
npm run test
npm run build:onprem
```

Requirements: exit 0 and **no errors or warnings** in the output. Fix and re-run until clean. If a fix for one CVE makes verification fail and cannot be repaired, revert that commit, treat that Jira as unfixable (To Do + comment), and re-verify the remaining commits.

## Steps 7–8: Podman + HCCM smoke

```bash
podman machine start
npm run start -w @koku-ui/koku-ui-hccm -- --clouddotEnv=stage
```

Do **not** use bare `npm run start:hccm` (interactive `fec` prompt fails in agent shells). Wait until webpack compiles. Then ask the user to smoke-check:

- HCCM: https://stage.foo.redhat.com:1337/openshift/cost-management

**End that message with this exact last line (bold, nothing after it):**

**Please open a couple of pages in the running UI and reply when done (or say skip).**

Stop the server after they reply (unless they want it left up). ROS smoke is **out of scope** for this skill.

## Step 9: Ask, then publish as `koku-ui-bot`

After smoke is confirmed or skipped:

1. Stop any running `fec` / chrome container left from smoke.
2. Present the CVE summary (fixed / unfixed, commits, verification).
3. **Ask whether to create the PR** — do not publish until they explicitly answer **Y**.

   **End that message with this exact last line (bold, nothing after it):**

   **Do you want me to create the PR as koku-ui-bot? (Y/N)**

4. If **N** / no: stop after the summary (leave local `cve-fixes` as-is).
5. If **Y** and there are no successful CVE commits: skip the PR and say so.
6. If **Y**: publish **one remote commit per successful CVE** authored by `koku-ui-bot`, then open the PR. Do **not** include unrelated files.

### Publish rules (same intent as dependency skill)

**Critical — commits must be authored by `koku-ui-bot`, not the human.**  
Org rulesets with `require_last_push_approval` ignore approvals from the commit author. Never force-reset `cve-fixes` to `main` when the tip has diverged or an open PR would become empty.

```bash
PREV_GH_USER="<active user recorded in Step 1>"
BASE_SHA="<main tip recorded in Step 1>"
REPO="project-koku/koku-ui"
BRANCH="cve-fixes"

gh auth switch --user koku-ui-bot
ACTIVE=$(gh api user --jq .login)
if [ "$ACTIVE" != "koku-ui-bot" ]; then
  echo "Failed to switch to koku-ui-bot (active=$ACTIVE); aborting publish"
  gh auth switch --user "$PREV_GH_USER" || true
  exit 1
fi
trap 'gh auth switch --user '"$PREV_GH_USER" EXIT

MAIN_SHA=$(gh api "repos/$REPO/git/ref/heads/main" --jq .object.sha)
if [ "$MAIN_SHA" != "$BASE_SHA" ]; then
  echo "main advanced since Step 1 ($BASE_SHA -> $MAIN_SHA); stop, refresh worktree from new main, re-verify, then retry publish"
  exit 1
fi

# Ensure remote cve-fixes ref without discarding unexpected tip changes:
# - missing  -> create at MAIN_SHA
# - == main  -> OK (publish on top)
# - otherwise -> STOP (do not force-reset / overwrite)
if gh api "repos/$REPO/git/ref/heads/$BRANCH" >/dev/null 2>&1; then
  TIP=$(gh api "repos/$REPO/git/ref/heads/$BRANCH" --jq .object.sha)
  if [ "$TIP" != "$MAIN_SHA" ]; then
    echo "remote $BRANCH tip ($TIP) != main ($MAIN_SHA); stop — do not overwrite"
    exit 1
  fi
else
  gh api -X POST "repos/$REPO/git/refs" -f ref="refs/heads/$BRANCH" -f sha="$MAIN_SHA"
fi
```

### Replay each local CVE commit

List local commits on `cve-fixes` after `BASE_SHA` in chronological order (`git rev-list --reverse ${BASE_SHA}..HEAD`). For **each** commit:

1. Read headline + body (`git log -1 --format='%s%n%n%b' <oid>`). Keep the Jira URL on its own line in the GraphQL message body.
2. Build `fileChanges` from that commit only:

```bash
git diff --name-status <oid>^ <oid>
# For each non-delete path: contents = git show <oid>:<path> (base64)
# For each delete: add to deletions
```

3. `createCommitOnBranch` with `branchName: cve-fixes`, `expectedHeadOid` = current remote tip, and that commit’s message + `fileChanges`.
4. On failure: **do not** reset the worktree; abort publish; restore `gh` user.

After all CVE commits are on the remote branch:

```bash
git fetch upstream cve-fixes
git reset --hard upstream/cve-fixes

gh pr create --repo project-koku/koku-ui --base main --head cve-fixes --title "<title>" --body "$(cat <<'EOF'
## Summary
<bullets: each fixed CVE + package/override>
<bullets: each unfixed CVE + reason>

## Test plan
- [x] lint (clean)
- [x] test (clean)
- [x] build:onprem
- [x] start HCCM smoke (or skipped by user)
EOF
)"
```

Always switch back to `$PREV_GH_USER` even if commit/PR creation fails.

Verify a tip commit shows `author: koku-ui-bot`, `committer: web-flow`, and `verified: true` before asking the user to approve the PR in GitHub.

**After a successful `gh pr create`, capture the PR URL.**

### Write Git Pull Request on fixed Jiras

For each **successfully fixed** Jira (not the unfixed ones):

1. Leave status **In Progress** (do not transition away).
2. `editJiraIssue` with field name **Git Pull Request** (id `customfield_10875`) set to the PR URL (markdown/plain URL is fine; existing tickets store an HTML link — either form that Jira accepts).

Example field entry: `{"name":"Git Pull Request","value":"https://github.com/project-koku/koku-ui/pull/NNNN"}`.

**End your final message with this last line** (bold, clickable URL, nothing after it), for example:

**PR: https://github.com/project-koku/koku-ui/pull/5917**

## Failure policy

At every step: attempt to fix before giving up. Prefer pinned/override rollback for a single bad CVE over abandoning the whole batch. Unfixable tickets get **To Do** + comment; the batch continues.

## Summary (required)

End with a summary like:

```markdown
## CVE fix summary — koku-ui

### Fixed
- `COST-8726` (CVE-…): <what changed> — commit `<headline>`
- …

### Unfixed (To Do + comment)
- `COST-8732`: <reason>
- …

### Verification
- [ ] lint clean
- [ ] test clean (no warnings)
- [ ] build:onprem passed
- [ ] podman machine running
- [ ] start HCCM (`--clouddotEnv=stage`) / webpack OK
- [ ] manual UI smoke — HCCM (user)
- [ ] user approved PR creation
- [ ] PR opened as koku-ui-bot on `cve-fixes`
- [ ] Git Pull Request field set on fixed Jiras
- [ ] gh user restored

### PR
- https://github.com/project-koku/koku-ui/pull/NNNN

### Blockers / follow-ups
- …
```
