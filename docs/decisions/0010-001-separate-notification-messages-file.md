---
status: accepted
date: 2026-11-30
---

# Separate notification messages source file

## Context and Problem Statement

ROS recommendation notifications come from a third-party (Kruize) API with English `message` strings and stable numeric `code`s. We need to localize those strings in `koku-ui-ros` without depending on API-side localization. Should the message descriptors live in the main `messages.ts` catalog or a separate source file?

Related plan: [`../plans/0010-ros-notification-messages.md`](../plans/0010-ros-notification-messages.md).

## Considered Options

- Put all notification descriptors in `src/locales/messages.ts`
- Add `src/locales/notificationMessages.ts` and keep the shared FormatJS compile output

## Decision Outcome

Chosen option: **`src/locales/notificationMessages.ts`**, because the strings are owned by another team's API contract and should stay maintainable apart from Cost Management UI copy. FormatJS already extracts `src/locales/*.ts` into one catalog, so a second IntlProvider is unnecessary.

### Consequences

- Message ids must stay unique across both locale source files (`notification_<code>`).
- Translators still see one Phrase/compiled catalog; only the TypeScript source is split.
