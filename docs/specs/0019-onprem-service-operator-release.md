---
date: 2026-12-15
plan: ../plans/0019-onprem-service-operator-release.md
---

# On-prem service-operator release

## Context

On-prem UI has no Chrome stage/prod and does not use app-interface. Production promotion is a Konflux `Release` manifest in `koku-service-operator` under `releases/koku-ui-onprem/`, opened as a GitHub PR. Operators previously assembled those YAMLs and CVE lists by hand. SaaS already has `release:all` → app-interface; on-prem needs a parallel path that does not create an app-interface MR.

## Requirements

- `npm run release:all` offers `koku-ui-onprem` alongside HCCM/ROS, and renames the SaaS bulk choice to `all (app-interface)`.
- On-prem release clones `project-koku/koku-service-operator`, adds one Release YAML for a confirmed Konflux snapshot, and supports PR / `oc create` as separate steps (Release specs are immutable; retries use a new `metadata.name`, not `oc apply`).
- Snapshot names follow `koku-ui-onprem-YYYYMMDD-HHMMSS-000`; Quay push SHAs are shown for verification only (no Konflux API).
- Advisory type follows on-prem release process step 3: `RHSA` / `RHBA` / `RHEA` from release content (`RHSA` > `RHBA` > `RHEA`). Only `RHSA` includes `cves`.
- Jira keys write to `releaseNotes.issues.fixed` (bugs, features, vulns). For `RHSA`, CVE notes come from `update-release-cves.py` plus CVEs pulled from Vulnerability Jiras.
- Document the flow in `apps/koku-ui-onprem/RELEASE.md`.

## Considered options

1. Extend `release-app-interface.sh` to also open service-operator PRs.
2. Separate `release-service-operator.sh`, selected from `release:all`.
3. Keep on-prem fully manual (no script).

## Outcome

Use option 2. Destination: [`scripts/release/release-service-operator.sh`](../../scripts/release/release-service-operator.sh), [`scripts/release/release-all.js`](../../scripts/release/release-all.js), [`apps/koku-ui-onprem/RELEASE.md`](../../apps/koku-ui-onprem/RELEASE.md), root [`package.json`](../../package.json).
