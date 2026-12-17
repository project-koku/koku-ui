import useChrome from './useChrome';
import useChromeLocale, { useChromeLocale as namedUseChromeLocale } from './useChromeLocale';

jest.mock('./useChrome', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockedUseChrome = useChrome as jest.MockedFunction<typeof useChrome>;

describe('useChromeLocale', () => {
  afterEach(() => {
    mockedUseChrome.mockReset();
  });

  test('returns undefined when the on-prem chrome has no locale', () => {
    mockedUseChrome.mockReturnValue({} as ReturnType<typeof useChrome>);

    expect(useChromeLocale()).toBeUndefined();
  });

  test('returns the chrome locale when one is set', () => {
    mockedUseChrome.mockReturnValue({ locale: 'de' } as unknown as ReturnType<typeof useChrome>);

    expect(useChromeLocale()).toBe('de');
  });

  test('exports the same hook as default and named export', () => {
    expect(namedUseChromeLocale).toBe(useChromeLocale);
  });
});
