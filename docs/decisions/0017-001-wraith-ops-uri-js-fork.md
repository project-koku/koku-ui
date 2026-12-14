---
status: accepted
date: 2026-12-14
---

# Override uri-js with @wraith-ops/uri-js

## Context and Problem Statement

CVE-2026-93690 affects `uri-js` through 4.4.1. There is no patched release on the official package; upstream has been idle since 2021. The vulnerable package reaches this monorepo only through transitive tooling (`ajv@6`). We needed a remediation scanners will accept without rewriting app code.

Related plan: [`../plans/0017-uri-js-cve-override.md`](../plans/0017-uri-js-cve-override.md).

## Considered Options

- Wait for an official garycourt/uri-js release past 4.4.1
- npm override to `@wraith-ops/uri-js@^4.4.2` (maintained fork, same API)
- npm override to `uri-js-replace` (WHATWG URL rewrite)
- Defer / accept risk because the package is not a production runtime dependency

## Decision Outcome

Chosen option: **override `uri-js` to `npm:@wraith-ops/uri-js@^4.4.2`**. Rejected waiting on upstream because it is abandoned and fix PRs remain unmerged. Rejected `uri-js-replace` for now because the fork preserves the original API that `ajv` expects with less behavioral risk. Rejected deferral because COST-8633 still flags the package in the component tree regardless of runtime exposure.

### Consequences

- Root `package.json` `overrides` must keep the alias until upstream is revived or consumers stop pulling `uri-js`.
- Lockfile `resolved` for `node_modules/uri-js` points at the `@wraith-ops/uri-js` tarball.
- Smoke lint/build remains the check that `ajv` still works with the fork.
