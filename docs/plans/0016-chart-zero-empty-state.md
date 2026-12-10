---
date: 2026-12-10
spec: ../specs/0016-chart-zero-empty-state.md
decisions:
  - ../decisions/0016-001-skeleton-vs-zero-empty.md
---

# Chart zero-value empty state (COST-8708)

## Context

[COST-8708](https://redhat.atlassian.net/browse/COST-8708): AWS account Cost breakdown Sankey goes blank at `$0.00` total cost. Drawing still needs non-zero links, but the UI previously reused the **loading skeleton** for that case.

Other HCCM/ROS charts (Victory time series, explorer, pie, bullet, ROS utilization) still mount axes and/or legends when values are zero, so they do not need an empty-state overlay.

## Approach

Show a compact in-card **"No data"** empty state **only for the Sankey** when it is ready and every link value is zero. Keep the Sankey skeleton while loading / not ready.

Keep HCCM [`ChartEmptyState`](../../apps/koku-ui-hccm/src/routes/components/charts/common/chartEmptyState.tsx), `hasPlottableChartValues` / `hasPlottableChartSeries`, and `messages.noData` available for future chart empty states — but do not wire them into charts that still render axes/legends. No ROS empty-state copy is required.

### HCCM Sankey — three states

1. **Loading / not ready** → existing `getSkeleton()`
2. **Ready, all link values are zero** → `ChartEmptyState` ("No data")
3. **Ready, at least one non-zero link** → ECharts Sankey

```mermaid
flowchart TD
  hs[CostBreakdownChart]
  hs --> ready{currency report units match data links?}
  ready -->|no| skeleton[Skeleton chart]
  ready -->|yes| hasLink{any link.value !== 0?}
  hasLink -->|no| empty["ChartEmptyState: No data"]
  hasLink -->|yes| sankey[ECharts Sankey]
```

## Out of scope

- Empty state on Victory / explorer / pie / bullet / ROS charts (they still render axes and/or legends at zero)
- Unifying HCCM/ROS chart utils into a shared package
