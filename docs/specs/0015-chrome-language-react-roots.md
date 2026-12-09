---
date: 2026-03-09
plan: ../plans/0015-chrome-language-react-roots.md
---

# Console language via getLocale / intl.ts

## Context

Hybrid Cloud Console exposes Account Console / SSO language as `chrome.locale` (renamed from `chrome.language`, RHCLOUD-53835). Cost Management previously froze locale from `navigator.language` in `intl.ts`. React roots already use `getLocale()` for `IntlProvider`. On-prem hard-coded English and lacked an i18n module. Product catalogs are not shipped yet.

## Requirements

- HCCM and ROS must prefer console locale for the global locale behind `getLocale()`, with navigator when Chrome locale is absent.
- React roots must keep `const locale = getLocale()` (no `useChrome` in `appEntry`).
- On-prem uses a navigator-only copy of today’s HCCM `i18n`, with no `useChrome`.

## Considered options

- Call `useChrome()` inside `intl.ts`
- Call `useChrome()` at `appEntry` / `IntlProvider` and leave `intl.ts` on navigator
- Read `window.insights.chrome.locale` (with `chrome.language` fallback) in `intl.ts` and keep roots on `getLocale()`

## Outcome

**Locale resolution lives in `intl.ts`**: `chrome.locale`, then `chrome.language`, then navigator. Roots stay on `getLocale()`. `useChrome` is not used in `intl.ts` because hooks are invalid there; the module reads the same fields the hook exposes. On-prem keeps navigator-only i18n.
