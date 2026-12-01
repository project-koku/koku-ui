---
date: 2026-11-30
spec: ../specs/0010-ros-notification-messages.md
decisions:
  - ../decisions/0010-001-separate-notification-messages-file.md
---

# Separate ROS notification messages file

## Answer

**Separate source file: yes.**  
**Separate translation catalog / Phrase project: no (and not required).**

[`apps/koku-ui-ros/package.json`](../../apps/koku-ui-ros/package.json) already extracts every TypeScript file under `src/locales/`:

```text
translations:extract → npx formatjs extract src/locales/*.ts
```

So a second file such as [`apps/koku-ui-ros/src/locales/notificationMessages.ts`](../../apps/koku-ui-ros/src/locales/notificationMessages.ts) is picked up automatically, merged into `build/messages/src/Messages.json`, then into `locales/translations.json` / `en.json` / `data.json`. `IntlProvider` in [`appEntry.tsx`](../../apps/koku-ui-ros/src/appEntry.tsx) keeps using one `messages` blob.

## Message ids

**Chosen convention:** `notification_${code}` (e.g. `notification_323004`).

## Constraints

- Message `id`s must be unique across **all** `src/locales/*.ts` files (extract merges into one JSON).
- Runtime lookup: map `notification.code` → `notification_${code}` descriptor → `intl.formatMessage(...)`; fall back to `notification.message` only for unknown codes.
- Wire the lookup where the API English string is shown today: [`optimizationsBreakdown.tsx`](../../apps/koku-ui-ros/src/routes/optimizations/optimizationsBreakdown/optimizationsBreakdown.tsx) (`notification.message`).

## Implementation shape

1. Add `notificationMessages.ts` with `defineMessages` using ids `notification_<code>` for known Kruize/ROS codes.
2. Add `getNotificationMessage` in [`utils/notifications.ts`](../../apps/koku-ui-ros/src/utils/notifications.ts).
3. Replace raw `notification.message` in the breakdown alert with that helper.
4. Run `npm run translations` in `koku-ui-ros` so extract/compile/datafile pick up the new file.
