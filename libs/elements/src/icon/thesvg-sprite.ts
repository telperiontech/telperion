/*
 * The built-in `thesvg` icon set of `<tp-icon>`.
 *
 * Resolves `${baseUrl}/${slug}/${variant}.svg` (defaults to the GLINCKER
 * theSVG jsDelivr mirror) through the shared icon-set registry. The whole SVG
 * body is kept (multi-colour logos, gradients); its internal ids are
 * namespaced per `(slug, variant)` so icons coexist in the shared sprite.
 */

import { IconSets } from "./icon-sets";

const SET = "thesvg";
const SLUG_PATTERN = /^[a-z0-9.-]+$/;
const VARIANT_PATTERN = /^[a-z0-9-]+$/;
let baseUrl = "https://cdn.jsdelivr.net/gh/glincker/thesvg@main/public/icons";

export interface TheSvgMeta {
  /** Slug requested. */
  slug: string;
  /** Variant requested (defaults to `"default"`). */
  variant: string;
  /** `viewBox` copied from the source SVG (falls back to `"0 0 24 24"`). */
  viewBox: string;
}

/**
 * The DOM id used for the `<symbol>` of a theSVG `(slug, variant)` pair.
 * Exposed so `<tp-icon>` and tests can build matching `<use href>` references.
 */
export function getTheSvgSymbolId(slug: string, variant: string = "default"): string {
  return IconSets.symbolId(SET, slug, variant);
}

/**
 * Override the CDN base URL used by the loader. Useful for self-hosting,
 * offline development, or pointing at the canonical site
 * (`https://thesvg.org/icons`). Trailing slashes are stripped.
 */
export function setTheSvgBaseUrl(url: string): void {
  baseUrl = url.replace(/\/+$/, "");
}

/**
 * Drop every cached theSVG symbol and remove it from the sprite. Intended for
 * test isolation; production code rarely needs to call this.
 */
export function clearTheSvgCache(): void {
  IconSets.clear(SET);
}

/**
 * The variants of `slug` currently in the sprite. Does not hit the network
 * and does not list variants that exist on the CDN but haven't been requested.
 */
export function listLoadedTheSvgVariants(slug: string): string[] {
  if (!SLUG_PATTERN.test(slug)) return [];

  return IconSets.loaded(SET)
    .filter(meta => meta.slug === slug)
    .map(meta => meta.variant ?? "default");
}

/**
 * Ensure the symbol of `(slug, variant)` is in the shared sprite. Resolves
 * once it is (immediately if it was already loaded). Safe to call repeatedly.
 *
 * Throws synchronously when either argument fails its whitelist
 * (`slug`: `/^[a-z0-9.-]+$/`, `variant`: `/^[a-z0-9-]+$/`).
 */
export function loadTheSvgIcon(slug: string, variant: string = "default"): Promise<TheSvgMeta> {
  if (!SLUG_PATTERN.test(slug)) {
    throw new Error(`[tp-icon] Invalid theSVG slug: ${JSON.stringify(slug)}`);
  }

  if (!VARIANT_PATTERN.test(variant)) {
    throw new Error(`[tp-icon] Invalid theSVG variant: ${JSON.stringify(variant)}`);
  }

  return IconSets.load(SET, slug, variant).then(meta => ({ slug, variant, viewBox: meta.viewBox }));
}

IconSets.define(SET, {
  defaultVariant: "default",
  async resolve(slug, variant = "default") {
    const res = await fetch(`${baseUrl}/${slug}/${variant}.svg`);

    if (!res.ok) {
      throw new Error(`[tp-icon] Failed to load theSVG "${slug}/${variant}": ${res.status} ${res.statusText}`);
    }

    return res.text();
  },
});
