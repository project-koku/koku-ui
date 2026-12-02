---
date: 2026-11-30
spec: ../specs/0011-doc-url-messages.md
decisions:
  - ../decisions/0011-001-skip-url-prefix-in-translations-test.md
---

# Separate doc URL messages (HCCM + ROS)

## Naming

- File: `docMessages.ts`
- Message ids: `doc_` + camelCase remainder (e.g. `docsKokuMetricsOperator` → `doc_kokuMetricsOperator`)
- Call sites: `messages.doc_*` via re-export from `messages`

## Scope

- HCCM: move all `docs*` URL entries into `docMessages.ts`
- ROS: move `docsOptimizations` → `doc_optimizations`
- Leave non-doc URLs such as `redHatStatusUrl` / `kokuAppUrl` in `messages.ts`

## Scripts

- `syncTranslations.js`: do not FR/DE-prefix strings that start with `http://` or `https://`
- `unused-messages.sh`: scan `messages.ts` and `docMessages.ts` only; skip `notificationMessages.ts`

## Verify

- `npm run translations` in both apps
- `translations:test` leaves URL values unprefixed
- `check:messages` does not flag `doc_*` as unused
