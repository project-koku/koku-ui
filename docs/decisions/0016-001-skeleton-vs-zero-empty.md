---
status: accepted
date: 2026-12-10
---

# Keep Sankey skeleton for loading; empty state only when ready

## Context and Problem Statement

The Cost breakdown Sankey reused its loading skeleton whenever every link value was zero. That made a genuine `$0.00` result look like unfinished loading. We needed a clear empty state without losing the loading affordance.

Related plan: [`../plans/0016-chart-zero-empty-state.md`](../plans/0016-chart-zero-empty-state.md).

## Considered Options

- Keep one UI for loading and all-zero (skeleton for both)
- Replace the skeleton with "No data" for loading and all-zero
- Keep the skeleton while loading; show "No data" only when the chart is ready and all values are zero

## Decision Outcome

Chosen option: **keep the Sankey skeleton for loading / not-ready; show "No data" only when ready and nothing to draw**. Rejected a single UI for both cases because zero cost is a real result, not a loading state. Rejected dropping the skeleton so currency/report transitions still show loading instead of a false empty state.

### Consequences

- Sankey call sites must separate readiness from all-zero checks.
- Charts that still render axes/legends at zero do not use this empty state; shared `ChartEmptyState` remains available for later.
