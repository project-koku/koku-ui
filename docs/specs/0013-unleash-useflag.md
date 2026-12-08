---
date: 2026-12-07
plan: ../plans/0013-unleash-useflag.md
---

# Reactive Unleash flag hooks

## Context

Cost Management UI gates features (including Settings → Exchange rates) on Unleash toggles via thin hooks in HCCM and ROS. Those hooks currently call `useUnleashClient().isEnabled()` during render. Unleash documents `useFlag` for UI binding because it subscribes to client `ready` and `update` events. Imperative `isEnabled` is intended for event handlers, not continuous UI state.

A Chrome-vs-Firefox discrepancy on `cost-management.koku-ui-hccm.exchange-rate` prompted review. Stickiness (per-browser `sessionId`) remains the likelier product cause, but the hooks should still follow the SDK recommendation so UI stays in sync when flags resolve or refresh.

## Requirements

- HCCM and ROS `useIsToggleEnabled` (and every exported toggle hook built on it) must read flag state through `useFlag(toggleName)`.
- Public hook names and Redux `useFeatureToggle` behavior stay the same: boolean values still flow into the store for non-hook callers.
- On-prem continues to resolve the same flag names through the existing `@unleash/proxy-client-react` stub’s `useFlag`.
- Unit tests assert `useFlag` inputs/outputs instead of a mocked client’s `isEnabled`.

## Considered options

- Keep `useUnleashClient().isEnabled()` and rely on `FlagProvider` context `ready` re-renders.
- Switch render-time gating to `useFlag` (Unleash-recommended for UI).
- Also gate screens on `useFlagsStatus().flagsReady` before reading flags.

## Outcome

Use `useFlag` for all existing toggle hooks in HCCM and ROS. Do not add a `flagsReady` loading gate in this change. Destination: same feature-toggle modules and jest Unleash mocks; no new API surface.
