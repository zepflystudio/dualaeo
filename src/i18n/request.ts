import { getRequestConfig } from 'next-intl/server';

/** English only at launch; every UI string goes through next-intl so more locales are a data change. */
export const DEFAULT_LOCALE = 'en';

export default getRequestConfig(async () => ({
  locale: DEFAULT_LOCALE,
  messages: (await import(`../../messages/${DEFAULT_LOCALE}.json`)).default,
}));
