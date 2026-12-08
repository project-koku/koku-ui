---
date: 2026-12-07
spec: ../specs/0014-firefox-featureflags-outage.md
---

# Firefox Exchange rates: featureflags 500 + Chrome cache

## Answer

**Yes — `GET /api/featureflags/v0` is the right API.** Insights Chrome hardcodes it as the Unleash client URL (`FEATURE_FLAGS_URL = ${origin}/api/featureflags/v0` in [featureFlagsClient.ts](https://github.com/RedHatInsights/insights-chrome/blob/master/src/components/FeatureFlags/featureFlagsClient.ts)). There is no separate Unleash URL that Cost Management calls for this flag.

Your observation (API **500**, but Chrome still evaluates the flag **true**) fits Chrome’s designed outage behavior:

1. Unleash client uses identity-scoped **localStorage** (`LocalStorageProvider` with prefix `unleash:repository:<orgId>:<userId>:`).
2. On init, Chrome **emits `update` from stored toggles** even when the network fetch fails (`FeatureFlagsProvider` listens for `initialized` and force-emits `update`).
3. A **500** makes the fetch throw (status ≥ 400 is rejected). Fresh clients with **no cache** evaluate unknown flags as **false**.
4. Chrome has a **warm cache** from an earlier successful fetch → Exchange rates stays on. Firefox (cold / empty cache) → stays off. Same API failure both browsers; different cache history.

koku-ui only calls `useFlag('cost-management.koku-ui-hccm.exchange-rate')`. It does not own the fetch, the 500, or the cache.

```mermaid
flowchart LR
  API["GET /api/featureflags/v0"] -->|"500"| Fail["Fetch rejected"]
  Fail --> ChromeCache["Chrome localStorage repo"]
  Fail --> FirefoxCold["Firefox empty cache"]
  ChromeCache -->|"bootstrap update"| On["exchange-rate true"]
  FirefoxCold -->|"default"| Off["exchange-rate false"]
```

Related platform work: Insights Chrome already documents / tests feature-flag outages (e.g. RHCLOUD-53834 / PR keeping UI usable when flags return 503 and flag-gated items stay hidden without cache).

## Confirm in DevTools (no koku-ui code change)

### Chrome

1. Application → Local Storage → keys matching `unleash:repository:` … `:repo`.
2. Parse the JSON; find `cost-management.koku-ui-hccm.exchange-rate` with `enabled: true`.
3. Optional proof: delete those `unleash:repository:*` keys, hard-reload. With the API still 500, Exchange rates should **disappear** (matches Firefox).

### Firefox

1. Same Network filter `featureflags` → expect the same **500**.
2. Local Storage: missing or empty `unleash:repository:…:repo` (or no exchange-rate entry).
3. Optional: `chrome:feature-flags:error` if present.

### Both

- Metrics POSTs to `/api/featureflags/v0/client/metrics` are unrelated to toggle evaluation; ignore them for this check.

## Escalation (outside koku-ui)

Root cause to fix is **`/api/featureflags/v0` returning 500** (platform Unleash proxy / Chrome feature-flags service), not Cost Management UI. Hand evidence to Insights Chrome / console platform: same-origin 500, Chrome cache keeps flags on, Firefox cold start keeps them off.

## Keep / do not change in koku-ui

- Keep the `useFlag` migration (correct SDK usage; not the Firefox fix).
- No Exchange rates UI workaround for a platform flag outage in this plan.
