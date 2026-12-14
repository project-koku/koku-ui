---
status: accepted
date: 2026-12-14
---

# Use version-scoped ws overrides

## Context and Problem Statement

CVE-2026-140009 is fixed in `ws@8.23.0` and `ws@7.5.14`. The monorepo already had a patched 8.x copy (`8.23.1`) but still nested vulnerable 7.x copies under Cypress and webpack-bundle-analyzer. We needed a remediation that clears the tracker without breaking tooling that requests `ws@^7`.

Related plan: [`../plans/0018-ws-cve-overrides.md`](../plans/0018-ws-cve-overrides.md).

## Considered Options

- Wait for parent packages to bump `ws`
- Override every `ws` to `8.23.2`
- Version-scoped overrides: `ws@7` → `7.5.15`, `ws@8` → `8.23.2`
- Bump only the hoisted 8.x copy

## Decision Outcome

Chosen option: **version-scoped overrides to `7.5.15` and `8.23.2`**. Rejected waiting because nested copies stay vulnerable indefinitely. Rejected forcing all consumers to 8.x to avoid an unnecessary major jump for Cypress chrome-remote-interface. Rejected bumping only 8.x because that leaves the CVE open via nested 7.x.

### Consequences

- Root `package.json` `overrides` must keep both pins until parents ship patched ranges.
- Lockfile should show no `ws@7` below 7.5.15 and no `ws@8` below 8.23.2.
- The same pins also cover the Dec 9 `ws` advisories fixed in those patch releases.
