---
date: 2026-12-07
spec: ../specs/0013-unleash-useflag.md
decisions:
  - ../decisions/0013-001-use-flag-over-client.md
---

# Use reactive Unleash `useFlag` for feature toggles

## Goal

Replace imperative `useUnleashClient().isEnabled()` with Unleash’s recommended reactive `useFlag()` in HCCM and ROS so flag UI re-subscribes to `ready` / `update`. Retest Exchange rates in Firefox after the change.

Prior diagnosis still stands: a stable Chrome-on / Firefox-off result is more often Unleash stickiness than this hook. This change is still the correct Unleash usage and is worth testing.

## Code change

In both apps, replace:

```ts
const useIsToggleEnabled = (toggle: FeatureToggleType) => {
  const client = useUnleashClient();
  return client?.isEnabled?.(toggle) ?? false;
};
```

with:

```ts
const useIsToggleEnabled = (toggle: FeatureToggleType) => {
  return useFlag(toggle);
};
```

Files:

- [`apps/koku-ui-hccm/src/components/featureToggle/featureToggle.tsx`](../../apps/koku-ui-hccm/src/components/featureToggle/featureToggle.tsx) — import `useFlag`, drop `useUnleashClient`
- [`apps/koku-ui-ros/src/components/featureToggle/featureToggle.tsx`](../../apps/koku-ui-ros/src/components/featureToggle/featureToggle.tsx) — same

On-prem stub already exports `useFlag` in [`libs/onprem-cloud-deps/src/unleash/proxy-client-react.ts`](../../libs/onprem-cloud-deps/src/unleash/proxy-client-react.ts); no stub change.

## Tests

[`apps/koku-ui-hccm/test/jest.setup.js`](../../apps/koku-ui-hccm/test/jest.setup.js) and [`apps/koku-ui-ros/test/jest.setup.js`](../../apps/koku-ui-ros/test/jest.setup.js) today mock only `useUnleashClient`. Add:

```js
useFlag: jest.fn(() => false),
```

Update [`featureToggle.test.tsx`](../../apps/koku-ui-hccm/src/components/featureToggle/featureToggle.test.tsx) (HCCM + ROS):

- Mock / assert `useFlag` instead of `client.isEnabled`
- Drop or rewrite “returns false when Unleash client is missing” (no longer applicable); `useFlag` default mock returning `false` covers the disabled path
- Keep Redux dispatch and debug-logging coverage via `useFlag` return values

Run the featureToggle tests in both apps.

## Out of scope

- Unleash admin strategy / stickiness investigation (still useful if Firefox stays off after this)
- Insights Chrome `FlagProvider` changes
- Calling `useFlagsStatus` to gate UI on `flagsReady` (not required for this test)
