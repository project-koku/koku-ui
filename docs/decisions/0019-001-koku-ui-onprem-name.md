---
status: accepted
date: 2026-12-15
---

# Use koku-ui-onprem for service-operator releases

## Context and Problem Statement

Some Konflux and Quay links use `koku-onprem`, while Tekton, existing `koku-service-operator` Release YAMLs, and this repo use `koku-ui-onprem`. The release script must pick one snapshot prefix, Quay repo, and `releases/` directory. Related plan: [`../plans/0019-onprem-service-operator-release.md`](../plans/0019-onprem-service-operator-release.md).

## Considered Options

- Target `koku-onprem` (matches some Konflux/Quay URLs).
- Target `koku-ui-onprem` (matches service-operator manifests and Tekton).

## Decision Outcome

Chosen: `koku-ui-onprem` for Quay, snapshot names, YAML paths, `releasePlan`, and `component`.

Existing operator releases and this repo’s build pipelines already use that name; aligning the script avoids writing manifests Konflux will not apply.
