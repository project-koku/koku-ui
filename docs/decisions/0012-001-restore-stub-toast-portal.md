---
status: accepted
date: 2026-12-03
---

# Restore toasts in onprem-cloud-deps stubs

## Context and Problem Statement

Currency enable failures on on-prem produce Redux error notifications, but users see no toast because `libs/onprem-cloud-deps` stubs ConsoleDot notifications with a silent store and empty portal. We need a way to surface those errors (and other settings toasts) on on-prem.

Related plan: [`../plans/0012-onprem-notification-portal.md`](../plans/0012-onprem-notification-portal.md).

## Considered Options

- Add an inline PatternFly `Alert` only around the exchange-rate enable toggle
- Add on-prem branching in HCCM `useSettingsNotifications` / a parallel toast system in `koku-ui-onprem`
- Implement a real subscribeable store + PatternFly toast `NotificationPortal` in `onprem-cloud-deps`

## Decision Outcome

Chosen option: **restore the stub portal in `onprem-cloud-deps`**, because HCCM already emits ConsoleDot-shaped notifications for settings success and failure. Fixing the stub restores all of those toasts without duplicating call sites or diverging SaaS/on-prem UX for this feature.

### Consequences

- On-prem webpack continues aliasing `@redhat-cloud-services` to the stubs; stubs now render toasts.
- Enable-rate and other settings flows need no on-prem-specific UI branches for notifications.
- ConsoleDot-only chrome (pagination, sentry/request ids) remains out of scope for the stub.
