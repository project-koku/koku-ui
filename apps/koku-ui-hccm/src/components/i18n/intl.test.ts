describe('i18n intl', () => {
  const originalInsights = (window as Window & { insights?: unknown }).insights;

  afterEach(() => {
    (window as Window & { insights?: unknown }).insights = originalInsights;
    jest.resetModules();
  });

  test('getLocale prefers chrome.locale when present', async () => {
    (window as any).insights = {
      chrome: { locale: 'zh-CN' },
    };
    jest.resetModules();
    const { getLocale } = await import('./intl');
    expect(getLocale()).toBe('zh-CN');
  });

  test('getLocale falls back to chrome.language when locale is absent', async () => {
    (window as any).insights = {
      chrome: { language: 'fr' },
    };
    jest.resetModules();
    const { getLocale } = await import('./intl');
    expect(getLocale()).toBe('fr');
  });

  test('getLocale falls back to navigator when chrome locale is absent', async () => {
    delete (window as any).insights;
    jest.resetModules();
    const { getLocale } = await import('./intl');
    expect(getLocale()).toMatch(/^[a-z]{2}/);
  });

  test('ignoreDefaultMessageError swallows missing translations', async () => {
    jest.resetModules();
    const { ignoreDefaultMessageError } = await import('./intl');
    expect(() => ignoreDefaultMessageError({ code: 'MISSING_TRANSLATION' })).not.toThrow();
  });

  test('ignoreDefaultMessageError rethrows other errors', async () => {
    jest.resetModules();
    const { ignoreDefaultMessageError } = await import('./intl');
    expect(() => ignoreDefaultMessageError({ code: 'OTHER' })).toThrow();
  });
});
