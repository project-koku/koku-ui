---
status: accepted
date: 2026-03-09
---

# Resolve console language in intl.ts, not at appEntry

## Context and Problem Statement

Cost Management should follow Hybrid Cloud Console language when available, while keeping `getLocale()` as the API used by `IntlProvider` and non-React code. `useChrome().language` is the documented React access path, but `intl.ts` is not a React component.

Related plan: [`../plans/0015-chrome-language-react-roots.md`](../plans/0015-chrome-language-react-roots.md).

## Considered Options

- Put `useChrome()` in `appEntry` and pass locale into `IntlProvider` (bypass `getLocale` at roots)
- Call `useChrome()` inside `intl.ts`
- Set locale in `intl.ts` from `window.insights.chrome.locale` (renamed from `language`, RHCLOUD-53835), with navigator fallback

## Decision Outcome

Chosen option: **resolve locale in `intl.ts` from `chrome.locale || chrome.language || navigator`**, leave React roots on `getLocale()`. Rejected calling `useChrome` in `intl.ts` (hooks rules). Rejected wiring the hook only at `appEntry` so the module singleton and `getLocale()` stay aligned with `IntlProvider`.

### Consequences

- One locale source for React and non-React consumers.
- Locale is fixed at module load; late Chrome language updates need a follow-up if required.
- On-prem keeps a navigator-only i18n copy without Chrome.
