---
status: accepted
date: 2026-12-07
---

# Use `useFlag` instead of client `isEnabled` for UI toggles

Related plan: [`../plans/0013-unleash-useflag.md`](../plans/0013-unleash-useflag.md)

## Context and Problem Statement

Feature toggles in HCCM/ROS drive tab visibility and other UI. We need a React binding that stays correct when Unleash becomes ready or later refreshes toggles. The SDK offers both `useFlag` and imperative `useUnleashClient().isEnabled()`.

## Considered Options

- `useUnleashClient().isEnabled(name)` in render (current)
- `useFlag(name)` for UI state

## Decision Outcome

Chosen: **`useFlag(name)`** for render-time feature gating.

`useUnleashClient().isEnabled` does not subscribe to client `update` events; Unleash documents it for imperative checks (e.g. click handlers). `useFlag` uses the SDK’s subscription path and matches the recommended UI pattern.

### Consequences

- Tests and jest setup must mock `useFlag` instead of (or in addition to) `useUnleashClient`.
- On-prem stub already implements `useFlag`; no new stub API.
- Does not by itself fix Unleash gradual-rollout stickiness across browsers.
