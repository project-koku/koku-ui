---
date: 2026-11-30
plan: ../plans/0011-doc-url-messages.md
---

# Separate documentation URL message catalogs

## Context

Cost Management UI stores documentation hrefs as react-intl messages (`docs*`). Mixing those URLs with UI copy makes catalogs harder to maintain, and `translations:test` prefixes every string with `FR`/`DE`, which breaks hrefs.

## Requirements

- Keep documentation URL descriptors in a dedicated `docMessages.ts` in HCCM and ROS.
- Use ids of the form `doc_<camelCase>` and expose them through the existing `messages` export.
- Leave URL strings unprefixed under `translations:test`.
- Extend `check:messages` to include `docMessages.ts`, but not `notificationMessages.ts` (API-driven ids).

## Considered options

1. Keep URLs in `messages.ts` and special-case them only in `translations:test`.
2. Split into `docMessages.ts` with renamed `doc_*` ids, re-export via `messages`, and skip http(s) prefixing by content.

## Outcome

Option 2. Source clarity matches the ROS notification catalog split, call sites stay on `messages.*`, and any http(s) URL in the compiled catalog remains a valid href during locale testing.
