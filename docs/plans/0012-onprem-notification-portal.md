---
date: 2026-12-03
spec: ../specs/0012-onprem-notification-portal.md
decisions:
  - ../decisions/0012-001-restore-stub-toast-portal.md
---

# On-prem notification portal (COST-8678)

## Context

Enabling a currency can return `400` with an actionable API detail (air-gapped static-coverage gate). SaaS shows that via `useSettingsNotifications` → ConsoleDot toasts. On-prem does not: webpack aliases `@redhat-cloud-services` to [`libs/onprem-cloud-deps`](../../libs/onprem-cloud-deps), where notifications are intentionally stubbed.

HCCM already builds the right payload:

- Failure in [`settingsActions.ts`](../../apps/koku-ui-hccm/src/store/settings/settingsActions.ts) uses `getErrorNotification` (danger toast + expandable API `detail`)
- [`exchangeRate.tsx`](../../apps/koku-ui-hccm/src/routes/settings/exchangeRates/exchangeRate/exchangeRate.tsx) already registers `useSettingsNotifications` for `currencyEnable` / `currencyDisable`
- [`enableRate.tsx`](../../apps/koku-ui-hccm/src/routes/settings/exchangeRates/exchangeRate/components/enable/enableRate.tsx) already reverts the switch on error

The silent stubs:

- [`NotificationPortal.tsx`](../../libs/onprem-cloud-deps/src/frontend-components-notifications/NotificationPortal.tsx) → empty `<div />`
- [`state.ts`](../../libs/onprem-cloud-deps/src/frontend-components-notifications/state.ts) → pushes to an array with no subscribers
- [`hooks.ts`](../../libs/onprem-cloud-deps/src/frontend-components-notifications/hooks.ts) → `useNotifications()` always returns `[]`

```mermaid
flowchart LR
  enableFail[Enable API 400]
  redux[settingsActions getErrorNotification]
  hook[useSettingsNotifications]
  add[useAddNotification]
  saas[SaaS ConsoleDot portal]
  onprem[onprem-cloud-deps stub]
  enableFail --> redux --> hook --> add
  add --> saas
  add --> onprem
  saas --> visible[Visible toast]
  onprem --> silent[No UI]
```

## Approach

Implement a small ConsoleDot-compatible toast layer inside `libs/onprem-cloud-deps` so existing HCCM hooks keep working. Do **not** add on-prem branches in `enableRate` or `useSettingsNotifications`, and do **not** add a page-only inline alert only for this toggle.

### 1. Subscribeable store ([`state.ts`](../../libs/onprem-cloud-deps/src/frontend-components-notifications/state.ts))

Mirror the real package API enough for HCCM:

- `addNotification(config)` assigns an `id`, appends, notifies subscribers
- `removeNotification(id)` / `clearNotifications()`
- `subscribe(cb)` / `getNotifications()`
- Honor `autoDismiss` / `dismissable` / `variant` / `title` / `description` (description may be a ReactNode from [`buildNotification`](../../apps/koku-ui-hccm/src/routes/settings/utils/buildNotification.tsx))

### 2. Provider + hooks

- Expose `subscribe`, `getNotifications`, and `removeNotification` from [`NotificationsProvider.tsx`](../../libs/onprem-cloud-deps/src/frontend-components-notifications/NotificationsProvider.tsx)
- Make [`hooks.ts`](../../libs/onprem-cloud-deps/src/frontend-components-notifications/hooks.ts) subscribe and return live notifications (same shape as ConsoleDot `useNotifications`)

### 3. Render toasts in [`NotificationPortal.tsx`](../../libs/onprem-cloud-deps/src/frontend-components-notifications/NotificationPortal.tsx)

- Portal to `document.body`
- PatternFly `Alert` / `AlertGroup` toast overlay (fixed top-right), close button, optional auto-dismiss (~8s when `autoDismiss !== false`)
- Keep CSS minimal and local to the lib (PatternFly tokens / classes only)

[`appEntry.tsx`](../../apps/koku-ui-hccm/src/appEntry.tsx) already mounts `<NotificationsPortal />`; no HCCM entry change needed once the stub renders.

### 4. Tests

- Store: add / remove / clear / subscribe notify
- Portal/hooks: adding a notification surfaces an alert with title (and description when present)
- No new enableRate UI tests required for display; existing settings thunk tests already assert enable/disable error notification titles

### 5. Docs (effort `0012`)

- Plan + spec under `docs/plans` / `docs/specs`
- Decision: restore stub portal vs inline-only enable alert / HCCM branching

## Out of scope

- Matching ConsoleDot pagination / sentry / request-id chrome
- COST-8679 readiness-gate mismatch (`is_enableable`)
- Changing enable/disable Redux or message copy
