---
date: 2026-12-10
plan: ../plans/0016-chart-zero-empty-state.md
---

# Chart zero-value empty state

## Context

When the Cost breakdown Sankey has all-zero link values, ECharts cannot draw a flow diagram and previously showed a loading skeleton, which looked like a blank or unfinished page (COST-8708). Other Cost Management charts still render axes and/or legends when values are zero, so a blank page is not the problem there.

## Requirements

- When the Cost breakdown Sankey is ready and every link value is zero, show an in-card **"No data"** empty state instead of the skeleton or a blank chart.
- Keep the Sankey skeleton while currency/report/units are not ready.
- Do not overlay empty state on charts that still render axes and/or legends at zero (Victory time series, explorer, pie, bullet, ROS utilization).
- Keep shared `ChartEmptyState`, plottability helpers, and `noData` message available for later reuse.

## Considered options

- Empty state for every all-zero chart surface
- Empty state only where the chart library draws nothing usable (Sankey)
- Keep one UI for Sankey loading and all-zero (skeleton for both)

## Outcome

**Sankey alone uses "No data" when ready with all-zero links.** Other charts keep rendering at zero. Shared empty-state building blocks remain in the repo for optional future use.
