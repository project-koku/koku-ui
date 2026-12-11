import useChrome from './useChrome';

/**
 * On-prem stand-in for `@redhat-cloud-services/frontend-components/useChromeLocale`,
 * which returns `useChrome().locale`. The on-prem chrome has no locale, so callers
 * fall back to their default.
 */
export const useChromeLocale = (): string | undefined => (useChrome() as { locale?: string }).locale;

export default useChromeLocale;
