import { Location } from '@angular/common';
import { DOCUMENT, inject } from '@angular/core';

/**
 * Tells an address of this app from others, for links the router did not make. Call it in an injection context.
 *
 * ```ts
 * readonly #path = appPath();
 *
 * // In an app below `/app`: '/projects/7?tab=a' for https://example.com/app/projects/7?tab=a, null for /blog
 * const path = this.#path(new URL(link.href));
 * ```
 *
 * @returns A function that gives an address as the router takes it, without the app's base path, or `null` when it is
 * of another origin or outside the base path
 */
export function appPath(): (url: URL) => string | null {
  const { baseURI } = inject(DOCUMENT);
  const base = new URL(inject(Location).prepareExternalUrl('/'), baseURI);

  // The slash on both sides keeps `/application` out of `/app`
  return ({ origin, pathname, search, hash }) => (origin === base.origin && `${pathname}/`.startsWith(base.pathname)
    ? `/${pathname.slice(base.pathname.length)}${search}${hash}`
    : null);
}
