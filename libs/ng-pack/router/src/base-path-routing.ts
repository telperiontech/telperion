import { APP_BASE_HREF, PlatformLocation } from '@angular/common';
import { type EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { UrlHandlingStrategy, type UrlTree } from '@angular/router';
import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';

/**
 * Leaves URLs outside the base path alone.
 *
 * It looks at the browser's URL, not at the `UrlTree`: the router strips the base path before it builds the tree,
 * so `/app` would look like a page inside `/app/calendar`. During a `popstate` that leaves the base path the
 * router then skips the navigation and does not touch the address bar.
 */
class BasePathUrlHandlingStrategy implements UrlHandlingStrategy {
  readonly #location = inject(PlatformLocation);
  readonly #base = `${withoutTrailingSlash(inject(APP_BASE_HREF))}/`;

  shouldProcessUrl(): boolean {
    // The slash on both sides keeps `/calendars` out of `/calendar`
    return `${this.#location.pathname}/`.startsWith(this.#base);
  }

  extract(url: UrlTree): UrlTree {
    return url;
  }

  merge(url: UrlTree): UrlTree {
    return url;
  }
}

/**
 * Runs the app's router below `basePath` and keeps it away from every other URL, for a page that holds more than
 * one router: an Angular app nested in another app, or in a site that changes pages without a reload.
 *
 * `APP_BASE_HREF` alone puts the base path in front of the app's URLs, but the router still hears every `popstate`.
 * When Back leaves the app (`/app/calendar` → `/app`) while it is still on the page, it takes `/app` for a page of
 * its own, shows its not-found route and writes `/app/calendar/app` into the address bar. With this, the router
 * ignores the navigation until the URL is below its base path again.
 *
 * @example
 * ```ts
 * import { provideRouter } from '@angular/router';
 * import { provideBasePathRouting } from '@telperion/ng-pack/router';
 *
 * bootstrapApplication(Calendar, {
 *   providers: [provideRouter(routes), provideBasePathRouting('/app/calendar')],
 * });
 * ```
 *
 * @param basePath The absolute path the app lives under, e.g. `'/app/calendar'`; `'/'` leaves every URL to it
 */
export function provideBasePathRouting(basePath: string): EnvironmentProviders {
  // As the browser writes it (percent-encoded): Angular compares it with the address bar as it is
  const { pathname } = new URL(basePath, 'http://base.invalid');

  return makeEnvironmentProviders([
    { provide: APP_BASE_HREF, useValue: pathname },
    { provide: UrlHandlingStrategy, useClass: BasePathUrlHandlingStrategy },
  ]);
}
