import { renderHook, waitFor } from '@testing-library/react';
import { useFlag } from '@unleash/proxy-client-react';
import React from 'react';
import { Provider } from 'react-redux';

import { createMockStoreCreator } from 'store/mockStore';
import { featureToggleReducer, featureToggleSelectors, featureToggleStateKey } from 'store/featureToggle';

import useFeatureToggle, { useIsDebugToggleEnabled, useIsNamespaceToggleEnabled } from './featureToggle';
import { FeatureToggleType } from './featureToggleType';

jest.mock('@redhat-cloud-services/frontend-components/useChrome', () => ({
  useChrome: () => ({
    language: 'en',
    auth: {
      getUser: jest.fn(() =>
        Promise.resolve({
          identity: { account_number: '123456' },
        })
      ),
    },
  }),
}));

const createUIStore = createMockStoreCreator({
  [featureToggleStateKey]: featureToggleReducer,
});

const wrapperFor =
  (store: ReturnType<typeof createUIStore>) =>
  ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>;

describe('featureToggle hooks', () => {
  beforeEach(() => {
    (useFlag as jest.Mock).mockReset();
    (useFlag as jest.Mock).mockReturnValue(false);
  });

  it('reports Unleash toggle state for each flag', () => {
    (useFlag as jest.Mock).mockImplementation((toggle: string) => toggle === FeatureToggleType.debug);

    const store = createUIStore();
    const { result } = renderHook(
      () => ({
        debug: useIsDebugToggleEnabled(),
        namespace: useIsNamespaceToggleEnabled(),
      }),
      { wrapper: wrapperFor(store) }
    );

    expect(result.current.debug).toBe(true);
    expect(result.current.namespace).toBe(false);
  });

  it('returns false when the flag is disabled', () => {
    const store = createUIStore();
    const { result } = renderHook(() => useIsDebugToggleEnabled(), {
      wrapper: wrapperFor(store),
    });

    expect(result.current).toBe(false);
  });

  it('dispatches Unleash toggle values into the store', async () => {
    (useFlag as jest.Mock).mockImplementation((toggle: string) => toggle === FeatureToggleType.namespace);

    const store = createUIStore();
    renderHook(() => useFeatureToggle(), { wrapper: wrapperFor(store) });

    await waitFor(() => {
      expect(featureToggleSelectors.selectIsNamespaceToggleEnabled(store.getState())).toBe(true);
      expect(featureToggleSelectors.selectIsDebugToggleEnabled(store.getState())).toBe(false);
    });
  });

  it('logs identity when the debug toggle is enabled', async () => {
    (useFlag as jest.Mock).mockImplementation((toggle: string) => toggle === FeatureToggleType.debug);
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);

    const store = createUIStore();
    renderHook(() => useFeatureToggle(), { wrapper: wrapperFor(store) });

    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith('User identity:', { account_number: '123456' });
    });

    logSpy.mockRestore();
  });
});
