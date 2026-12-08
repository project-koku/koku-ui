---
date: 2026-12-07
plan: ../plans/0014-firefox-featureflags-outage.md
---

# Feature-flag outage vs browser cache

## Context

Settings → Exchange rates is gated in koku-ui solely by Unleash `cost-management.koku-ui-hccm.exchange-rate` via `useFlag`. SaaS does not host Unleash; Insights Chrome provides `FlagProvider` and fetches toggles from same-origin `GET /api/featureflags/v0`, persisting them in identity-scoped localStorage.

The flag appeared enabled in Chrome and disabled in Firefox. The Unleash strategy is standard (not gradual rollout). Switching koku-ui to reactive `useFlag` did not change Firefox. Network inspection showed `/api/featureflags/v0` returning **500** while Chrome still reported the flag **true**.

## Requirements

- Establish whether Cost Management UI owns the Chrome/Firefox discrepancy.
- Identify the correct client-visible feature-flags endpoint and how Chrome behaves when it fails.
- Give a reproducible DevTools path to confirm cache bootstrap vs live API.
- Point remediation at the owning system when the API is failing.

## Considered options

- Treat the discrepancy as a koku-ui React Unleash binding bug.
- Treat it as Unleash gradual-rollout stickiness across browsers.
- Treat it as Insights Chrome serving cached toggles after a featureflags API outage (cold browser stays off).

## Outcome

The correct diagnosis is the third: **`/api/featureflags/v0` is the Unleash endpoint; a 500 plus Chrome localStorage bootstrap explains Chrome-on / Firefox-off.** Destination for a fix is the platform feature-flags service / Insights Chrome outage path, not Exchange rates UI in koku-ui. koku-ui keeps `useFlag` usage; no app workaround is required for this outage pattern.
