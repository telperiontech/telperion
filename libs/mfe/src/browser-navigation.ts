import { defer, distinctUntilChanged, EMPTY, fromEvent, map, merge, startWith } from 'rxjs';

import type { MfeNavigation } from './contract';

/** Options of {@link browserNavigation} */
export interface BrowserNavigationOptions {
  /**
   * Whether an address of the site is a page of this app, and not a file or another app
   *
   * @default every address is
   */
  readonly isPage?: (url: URL) => boolean;
}

/**
 * The browser's own history as a {@link MfeNavigation}, for a shell without a router, or with one that follows
 * `popstate`:
 *
 * ```ts
 * mountMfe({ navigation: browserNavigation(), … });
 * ```
 *
 * - Every navigation of a remote is told with a `popstate`, as Back and Forward are, so the shell's own code hears it.
 * - Addresses the shell writes with `history.pushState()` are heard where the browser has the Navigation API; elsewhere
 *   dispatch a `popstate` after it.
 * - An address that is no page of the app, or of another origin, is loaded as a document, and `navigate()` answers
 *   `false`.
 *
 * It refuses nothing. A shell whose router has guards writes its own `navigation` over that router, so that `navigate()`
 * tells whether it went there.
 */
export function browserNavigation({ isPage = () => true }: BrowserNavigationOptions = {}): MfeNavigation {
  const current = () => pathOf(new URL(location.href));

  return {
    url$: defer(() => merge(fromEvent(window, 'popstate'), entryChanges()).pipe(startWith(null), map(current), distinctUntilChanged())),
    navigate: async (url, { replace = false } = {}) => {
      const target = new URL(url, location.href);

      if (target.origin !== location.origin || !isPage(target)) {
        location.assign(target.href);

        return false;
      }

      // The same page again adds nothing to the history, as with a link to the current page
      if (pathOf(target) !== current()) {
        history[replace ? 'replaceState' : 'pushState'](null, '', target.href);
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
      }

      return true;
    },
  };
}

function pathOf({ pathname, search, hash }: URL): string {
  return `${pathname}${search}${hash}`;
}

/** Every change of the address, by whomever */
function entryChanges() {
  const { navigation } = window as { navigation?: EventTarget };

  return navigation ? fromEvent(navigation, 'currententrychange') : EMPTY;
}
