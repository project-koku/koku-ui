import { renderHook, waitFor } from '@testing-library/react';
import { useFlag } from '@unleash/proxy-client-react';
import React from 'react';
import { Provider } from 'react-redux';

import { FeatureToggleReducer, FeatureToggleSelectors, FeatureToggleStateKey } from 'store/featureToggle';
import { createMockStoreCreator } from 'store/mockStore';

import {
  useFeatureToggle,
  useIsAwsEc2InstancesToggleEnabled,
  useIsDebugToggleEnabled,
  useIsExportsToggleEnabled,
  useIsNamespaceToggleEnabled,
  useIsOrgAdmin,
  useIsPriceListRatesToggleEnabled,
  useIsSystemsToggleEnabled,
} from './featureToggle';
import { FeatureToggleType } from './featureToggleType';

const mockGetUser = jest.fn(() =>
  Promise.resolve({
    identity: {
      user: { is_org_admin: true },
    },
  })
);

jest.mock('@redhat-cloud-services/frontend-components/useChrome', () => ({
  useChrome: () => ({
    language: 'en',
    auth: {
      getUser: (...args: unknown[]) => mockGetUser(...args),
    },
  }),
}));

const createUIStore = createMockStoreCreator({
  [FeatureToggleStateKey]: FeatureToggleReducer,
});

const wrapperFor =
  (store: ReturnType<typeof createUIStore>) =>
  ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>;

describe('featureToggle hooks', () => {
  beforeEach(() => {
    (useFlag as jest.Mock).mockReset();
    (useFlag as jest.Mock).mockReturnValue(false);
    mockGetUser.mockReset();
    mockGetUser.mockResolvedValue({
      identity: {
        user: { is_org_admin: true },
      },
    });
  });

  it('reports Unleash toggle state for each flag', () => {
    (useFlag as jest.Mock).mockImplementation((toggle: string) => toggle === FeatureToggleType.debug);

    const store = createUIStore();
    const { result } = renderHook(
      () => ({
        awsEc2: useIsAwsEc2InstancesToggleEnabled(),
        debug: useIsDebugToggleEnabled(),
        exports: useIsExportsToggleEnabled(),
        namespace: useIsNamespaceToggleEnabled(),
        priceListRates: useIsPriceListRatesToggleEnabled(),
        systems: useIsSystemsToggleEnabled(),
      }),
      { wrapper: wrapperFor(store) }
    );

    expect(result.current.debug).toBe(true);
    expect(result.current.awsEc2).toBe(false);
    expect(result.current.exports).toBe(false);
    expect(result.current.namespace).toBe(false);
    expect(result.current.priceListRates).toBe(false);
    expect(result.current.systems).toBe(false);
  });

  it('returns false when the flag is disabled', () => {
    const store = createUIStore();
    const { result } = renderHook(() => useIsDebugToggleEnabled(), {
      wrapper: wrapperFor(store),
    });

    expect(result.current).toBe(false);
  });

  it('resolves org admin from chrome identity', async () => {
    const store = createUIStore();
    const { result } = renderHook(() => useIsOrgAdmin(), {
      wrapper: wrapperFor(store),
    });

    await waitFor(() => expect(result.current).toBe(true));
  });

  it('ignores org admin updates after unmount', async () => {
    let resolveUser: (value: unknown) => void = () => undefined;
    mockGetUser.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveUser = resolve;
        })
    );

    const store = createUIStore();
    const { unmount } = renderHook(() => useIsOrgAdmin(), {
      wrapper: wrapperFor(store),
    });

    unmount();
    resolveUser({
      identity: {
        user: { is_org_admin: true },
      },
    });

    await Promise.resolve();
  });

  it('dispatches Unleash toggle values into the store', async () => {
    (useFlag as jest.Mock).mockImplementation((toggle: string) => toggle === FeatureToggleType.systems);

    const store = createUIStore();
    renderHook(() => useFeatureToggle(), { wrapper: wrapperFor(store) });

    await waitFor(() => {
      expect(FeatureToggleSelectors.selectIsSystemsToggleEnabled(store.getState())).toBe(true);
      expect(FeatureToggleSelectors.selectIsDebugToggleEnabled(store.getState())).toBe(false);
    });
  });

  it('logs identity when the debug toggle is enabled', async () => {
    (useFlag as jest.Mock).mockImplementation((toggle: string) => toggle === FeatureToggleType.debug);
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);

    const store = createUIStore();
    renderHook(() => useFeatureToggle(), { wrapper: wrapperFor(store) });

    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith(
        'User identity:',
        expect.objectContaining({
          user: { is_org_admin: true },
        })
      );
    });

    logSpy.mockRestore();
  });
});
