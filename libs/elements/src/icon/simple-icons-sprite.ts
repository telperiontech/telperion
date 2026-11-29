/*
 * The built-in `simple-icons` icon set of `<tp-icon>`.
 *
 * Resolves `${baseUrl}/${slug}` (defaults to the official Simple Icons CDN)
 * through the shared icon-set registry, so the icon lands in the one shared
 * sprite and `<tp-icon family="simple-icons" slug="…">` instances reference it
 * via `<use href>`.
 */

import { IconSets } from "./icon-sets";

const SET = "simple-icons";
const SLUG_PATTERN = /^[a-z0-9.-]+$/;
let baseUrl = "https://cdn.simpleicons.org";

export interface SimpleIconMeta {
  /** Human-readable brand title taken from the SVG's `<title>` element. */
  title: string;
}

/**
 * The DOM id used for the `<symbol>` of a Simple Icons slug. Exposed so
 * `<tp-icon>` and tests can build matching `<use href>` references.
 */
export function getSimpleIconSymbolId(slug: string): string {
  return IconSets.symbolId(SET, slug);
}

/**
 * Override the CDN base URL used by the loader. Useful for self-hosting,
 * offline development, or pointing at a regional mirror. Trailing slashes
 * are stripped. To serve the icons from files or the app bundle instead,
 * register your own set with `IconSets.register`.
 *
 * @example
 * ```ts
 * setSimpleIconsBaseUrl("/assets/simple-icons");
 * ```
 */
export function setSimpleIconsBaseUrl(url: string): void {
  baseUrl = url.replace(/\/+$/, "");
}

/**
 * Drop every cached Simple Icons symbol and remove it from the sprite.
 * Intended for test isolation; production code rarely needs to call this.
 */
export function clearSimpleIconsCache(): void {
  IconSets.clear(SET);
}

/**
 * Ensure the symbol of `slug` is in the shared sprite. Resolves once it is
 * (immediately if it was already loaded). Safe to call repeatedly.
 *
 * Throws synchronously for slugs that don't match the Simple Icons slug
 * grammar (`/^[a-z0-9.-]+$/`).
 */
export function loadSimpleIcon(slug: string): Promise<SimpleIconMeta> {
  if (!SLUG_PATTERN.test(slug)) {
    throw new Error(`[tp-icon] Invalid Simple Icons slug: ${JSON.stringify(slug)}`);
  }

  return IconSets.load(SET, slug).then(meta => ({ title: meta.title ?? slug }));
}

IconSets.define(SET, {
  async resolve(slug) {
    const res = await fetch(`${baseUrl}/${slug}`);

    if (!res.ok) {
      throw new Error(`[tp-icon] Failed to load Simple Icons slug "${slug}": ${res.status} ${res.statusText}`);
    }

    const text = await res.text();

    if (!/<path[\s/>]/.test(text)) {
      throw new Error(`[tp-icon] No <path> found in SVG for slug "${slug}"`);
    }

    return text;
  },
});
