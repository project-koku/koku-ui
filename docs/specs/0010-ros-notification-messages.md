---
date: 2026-11-30
plan: ../plans/0010-ros-notification-messages.md
---

# Localize ROS recommendation notifications by code

## Context

Hybrid Cloud Console is going multilingual. ROS recommendation alerts currently render English `notification.message` strings from the Kruize/ROS API. That API is owned by another team, so Cost Management cannot rely on localized API payloads for Summit 2027. Notification objects already include stable numeric `code` values that the UI can map to its own react-intl catalog.

## Requirements

- Show localized recommendation notification text in the optimizations breakdown alert when a known `notification.code` is present.
- Keep English API `message` as a fallback for unknown codes.
- Isolate foreign-API notification strings from the main ROS UI message catalog so they can be maintained separately.
- Continue using the existing FormatJS extract/compile pipeline and a single `IntlProvider` messages blob.

## Considered options

1. Put notification strings in `messages.ts` with the rest of the ROS UI copy.
2. Add a separate `notificationMessages.ts` under `src/locales/` that FormatJS still merges into the same compiled catalog.
3. Ship a second Intl catalog / provider only for notifications.

## Outcome

Use option 2: a separate TypeScript source file (`notificationMessages.ts`) with message ids `notification_<code>`, looked up via `getNotificationMessage`, rendered from the optimizations breakdown alert. Option 1 was rejected to keep foreign-API strings maintainable apart from Cost Management UI copy. Option 3 was rejected as unnecessary given the existing `src/locales/*.ts` extract glob.
