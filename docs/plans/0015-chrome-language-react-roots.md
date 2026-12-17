---
date: 2026-03-09
spec: ../specs/0015-chrome-language-react-roots.md
decisions:
  - ../decisions/0015-001-locale-in-intl-ts.md
---

# Chrome language via intl.ts (getLocale unchanged at roots)

## Approach

Resolve locale in HCCM/ROS [`intl.ts`](../../apps/koku-ui-hccm/src/components/i18n/intl.ts) so existing `getLocale()` call sites (including `appEntry`) pick it up:

```ts
const chrome = window.insights?.chrome;
const language = chrome?.locale || chrome?.language;
const locale = language || navigator.language.split(/[-_]/)[0] || 'en';
```

This is the same resolution as `useChrome().locale || navigator…`. **`useChrome` cannot run in `intl.ts`**. Chrome renamed `language` → `locale` (RHCLOUD-53835); keep a `language` fallback for older Chrome.

- Leave `appEntry` / `optimizationsWrapper` on `const locale = getLocale()`
- Use Chrome values **as-is** (`zh-CN`)
- On-prem keeps a copy of **today’s** navigator-only `i18n` (no Chrome, no `useChrome`)

```mermaid
flowchart TD
  chrome["insights.chrome.language"]
  nav["navigator.language"]
  intlTs["intl.ts locale"]
  getLocale["getLocale"]
  provider["IntlProvider via getLocale"]
  chrome -->|"if defined"| intlTs
  nav -->|"else"| intlTs
  intlTs --> getLocale
  getLocale --> provider
```

## Implementation

### 1. HCCM and ROS `intl.ts`

- Prefer `window.insights.chrome.language` when defined
- Else `navigator.language` primary subtag || `'en'`
- Do **not** change React roots away from `getLocale()`

### 2. On-prem — copy today’s HCCM `i18n` unchanged (no useChrome)

- Navigator-only `getLocale` / `intl.ts` copy
- Wire `App.tsx` with `getLocale()`; minimal `locales/data.json`
- Do not add `language` to the chrome stub

### 3. Tests / docs

- Unit-test chrome language present vs navigator fallback (module reload)
- Decision: locale source in `intl.ts` vs hook at roots

## Out of scope

- Calling `useChrome()` inside `intl.ts` (invalid)
- `setLocale` / reactive updates after Account Console return
- Shipping Phrase catalogs

## Consequences

- SaaS follows console language when Chrome has set `language` before module init
- On-prem / missing `language`: navigator
- Module `intl` and `IntlProvider` share the same `getLocale()` locale
