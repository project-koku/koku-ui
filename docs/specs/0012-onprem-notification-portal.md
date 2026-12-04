---
date: 2026-12-03
plan: ../plans/0012-onprem-notification-portal.md
---

# On-prem toast notifications for settings updates

## Context

On-prem builds remap `@redhat-cloud-services` to [`libs/onprem-cloud-deps`](../../libs/onprem-cloud-deps). Those stubs previously accepted `addNotification` calls but rendered nothing, so settings success/error toasts (including currency enable/disable API errors from [COST-8678](https://redhat.atlassian.net/browse/COST-8678)) never appeared. SaaS continues to use the real ConsoleDot notification package.

## Requirements

- On-prem must show toast alerts for the same settings notification payloads HCCM already builds (`useSettingsNotifications` + `getErrorNotification` / `buildNotification`).
- Danger toasts must keep title, description, and optional expandable API `detail` (ReactNode description).
- Users can dismiss toasts; auto-dismiss follows the ConsoleDot default unless `autoDismiss: false`.
- No SaaS/on-prem branching in HCCM enable-rate or settings notification hooks.

## Considered options

1. Inline PatternFly `Alert` only on the exchange-rate enable toggle / table.
2. Branch `useSettingsNotifications` for on-prem with a separate toast system in `koku-ui-onprem`.
3. Implement a ConsoleDot-compatible subscribeable store and PatternFly toast portal inside `onprem-cloud-deps`.

## Outcome

Option 3. Destination: visible on-prem toasts for all existing settings notification call sites by fixing the stub layer, keeping HCCM on one notification pipeline for SaaS and on-prem.
