import { expireCookies } from '@telperion/dom-utils/cookie/expire-cookies';
import { loadScript } from '@telperion/dom-utils/script/load-script';

import { referrerOrigin } from '@telperion/analytics/privacy/referrer-origin';

import type { AnalyticsPage } from './page';

/**
 * The {@link AnalyticsPage} of a browser document: its origin, the referrer's origin, its window as the globals, and
 * scripts and cookies through `@telperion/dom-utils`
 *
 * @param document The page's document; the global `document` by default
 * @returns The page analytics runs in
 */
export function browserPage(document: Document = globalThis.document): AnalyticsPage {
  return {
    origin: document.location.origin,
    referrer: referrerOrigin(document.referrer),
    globals: (document.defaultView ?? globalThis) as unknown as Record<string, unknown>,
    loadScript: src => loadScript(src, { document }),
    expireCookies: match => void expireCookies(match, { document }),
  };
}
