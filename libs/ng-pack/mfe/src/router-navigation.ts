import { Location } from '@angular/common';
import { DOCUMENT, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import type { MfeNavigation } from '@telperion/mfe';
import { appPath } from '@telperion/ng-pack/router';
import { defer, distinctUntilChanged, filter, map, startWith } from 'rxjs';

import { SHELL_NAVIGATION } from './provide-mfe';

/**
 * This app's `Router` as the address bar of its remotes. An address that is no page of this app goes to the shell around
 * it, and in the outermost shell it is loaded as a document. Call it in an injection context.
 *
 * @param isPage Whether an address below the app's base path is one of its pages
 */
export function routerNavigation(isPage: (url: URL) => boolean): MfeNavigation {
  const router = inject(Router);
  const location = inject(Location);
  const document = inject(DOCUMENT);
  const path = appPath();
  const outside = inject(SHELL_NAVIGATION, { optional: true }) ?? documentNavigation(document);
  const current = () => location.prepareExternalUrl(router.url);
  const inside: Pick<MfeNavigation, 'navigate'> = {
    navigate: async (url, { replace = false } = {}) =>
      // The router answers `false` for the page it is at already
      router.serializeUrl(router.parseUrl(url)) === router.url
      || router.navigateByUrl(url, { replaceUrl: replace, scroll: replace ? 'manual' : 'after-transition' }),
  };

  return {
    url$: defer(() => router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      startWith(null),
      map(current),
      distinctUntilChanged(),
    )),
    navigate: (address, options) => {
      const url = new URL(address, document.location.href);
      const page = isPage(url) ? path(url) : null;

      return page === null ? outside.navigate(address, options) : inside.navigate(page, options);
    },
  };
}

function documentNavigation({ location }: Document): Pick<MfeNavigation, 'navigate'> {
  return {
    navigate: async url => {
      location.assign(url);

      return false;
    },
  };
}
