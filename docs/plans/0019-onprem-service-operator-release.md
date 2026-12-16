---
date: 2026-12-15
spec: ../specs/0019-onprem-service-operator-release.md
decisions:
  - ../decisions/0019-001-koku-ui-onprem-name.md
---

# On-prem service-operator release script

## Context

SaaS prod uses [`scripts/release/release-all.js`](../../scripts/release/release-all.js) → [`release-app-interface.sh`](../../scripts/release/release-app-interface.sh) (GitLab MR). On-prem prod is a Konflux `Release` YAML under [`project-koku/koku-service-operator`](https://github.com/project-koku/koku-service-operator) `releases/koku-ui-onprem/`, opened as a GitHub PR (see [#268](https://github.com/project-koku/koku-service-operator/pull/268), [#208](https://github.com/project-koku/koku-service-operator/pull/208)).

**Component name:** `koku-ui-onprem` (not `koku-onprem`). Quay (verification tags): `project-koku/koku-ui-onprem`. Catalog image: `costmanagement/costmanagement-ui-rhel10`.

```mermaid
flowchart TD
  releaseAll["npm run release:all"] --> menu{App choice}
  menu -->|hccm/ros/all app-interface| ai[release-app-interface.sh]
  menu -->|koku-ui-onprem| so[release-service-operator.sh]
  so --> snap[Confirm snapshot name]
  so --> quay[Show latest Quay push SHA]
  so --> yaml[Write Release YAML skeleton]
  yaml --> updater[update-release-cves.py prod vs stage]
  updater --> review[Show fixed plus still-on-stage CVEs]
  review --> addMore{Add more CVEs?}
  addMore -->|yes| manual[Merge user CVE IDs into YAML]
  addMore -->|no| pr[gh pr create on koku-service-operator]
  manual --> pr
```

## Changes

### 1. [`scripts/release/release-all.js`](../../scripts/release/release-all.js)

- Choices: `koku-ui-hccm`, `koku-ui-ros`, `koku-ui-onprem`, `all (app-interface)` (replace bare `all`).
- Ask “update app-interface fork master?” only for HCCM/ROS/all (app-interface).
- On `koku-ui-onprem`, spawn `release-service-operator.sh` (optional `-x` when debug).
- Update usage text: SaaS = app-interface MR; on-prem = service-operator PR.

### 2. New [`scripts/release/release-service-operator.sh`](../../scripts/release/release-service-operator.sh)

POSIX `sh`, same style as `release-app-interface.sh`.

**Flow**

1. Require `jq`, `gh`, `git`, `curl`; for CVE updater also `python3` + Mike Farah `yq` v4.
2. Clone `git@github.com:project-koku/koku-service-operator.git` into a temp dir.
3. Resolve **Quay evidence**: newest active **40-char hex** tag on `project-koku/koku-ui-onprem` (skip `latest` / non-SHA). Print full/short SHA + Quay link for confirmation. Do not invent a snapshot from Quay alone.
4. Prompt for **Konflux snapshot** (required). Accept `koku-ui-onprem-YYYYMMDD-HHMMSS-000` or a longer Konflux release name and strip to the snapshot stem. Validate pattern; abort if `releases/koku-ui-onprem/<snapshot>.yaml` already exists.
5. Write skeleton Release YAML matching prior PRs:
   - Path: `releases/koku-ui-onprem/<snapshot>.yaml`
   - `metadata.name`: `<snapshot>-prod-1`
   - `metadata.labels.release.appstudio.openshift.io/author`: prompt / `RELEASE_AUTHOR` / `gh` login
   - `namespace`: `cost-mgmt-dev-tenant`
   - `spec.releasePlan`: `koku-ui-onprem-prod`
   - `spec.snapshot`: snapshot
   - Prompt advisory type from content (`RHSA` > `RHBA` > `RHEA`); only `RHSA` gets a `cves` section
   - `releaseNotes.issues.fixed` from Jira keys (bugs/features/vulns); `automated: "false"` label
   - References: RHSA includes security classification; RHBA/RHEA omit it
6. **CVEs (RHSA only) — catalog updater, then optional Jira Vulnerability CVE adds**
   - Default catalog URLs (confirm/override; pin `?image=…&architecture=…` when needed):
     - Prod: `https://catalog.redhat.com/en/software/containers/costmanagement/costmanagement-ui-rhel10/6a61352573959eecfb2275d5#security`
     - Stage: `https://catalog.stage.redhat.com/en/software/containers/costmanagement/costmanagement-ui-rhel10/6a613526f9456113ab924dd9#security`
   - Run `releases/scripts/update-release-cves.py` (dry-run then apply) with `--component koku-ui-onprem`. The script treats prod∖stage as fixed. Surface `--confirm-clean-stage` if staging inventory is empty.
   - After the updater: print the fixed CVE set it wrote, and prominently show CVEs **still flagged on stage** (the updater already emits `Still flagged in staging: …`). Those are the usual gap when the stage security tab lags—fixed in packages but still listed on stage, so the updater excludes them.
   - Optionally list current stage-catalog CVE IDs as review context (same inventory the updater used).
   - Prompt: “Add any CVEs not captured above?” Accept space/comma-separated `CVE-…` or `https://access.redhat.com/security/cve/CVE-…`. Normalize IDs; skip duplicates already in the YAML; merge new entries with `component: koku-ui-onprem` and `packages: []`, and append matching CVE references. Warn that empty `packages` should be filled before merge when known.
   - Allow skipping the updater only as an escape hatch (manual-only / empty list); normal path is updater + optional adds.
7. Commit on branch `release-koku-ui-onprem-<snapshot>`; `gh pr create` against `main` with title `Release <snapshot>` and a short body (snapshot, Quay SHA, CVE counts / manual adds). Print PR URL.

Flags: `-h`, optional `-n` dry-run (print plan / write nothing or no push), debug via `sh -x` from release-all.

### 3. Docs and npm wiring

- Expand [`apps/koku-ui-onprem/RELEASE.md`](../../apps/koku-ui-onprem/RELEASE.md): Konflux stage → service-operator Release PR → link to operator `releases/README.md` / updater; mention `npm run release:all` → `koku-ui-onprem`.
- Root [`package.json`](../../package.json): keep `release:all`. App [`apps/koku-ui-onprem/package.json`](../../apps/koku-ui-onprem/package.json): `release:service-operator` (like HCCM `release:app-interface`).

### 4. Out of scope

- No app-interface MR for on-prem.
- No Konflux API automation (auth-gated); snapshot is operator-confirmed.
- Do not revive archived [`release-onprem.sh`](../../.archive/scripts/release/release-onprem.sh) (old `release-onprem` branch assembly).

## Decision

Use **`koku-ui-onprem`** everywhere (Quay, snapshot prefix, YAML dir, `releasePlan`, component). Rejected `koku-onprem` despite some Konflux/Quay links using that name—existing operator manifests and this repo’s Tekton use `koku-ui-onprem`.
