import type { Signal } from '@angular/core';

/**
 * Turns a page title into the document title: a string with a `%s` placeholder (`'%s · Acme'`)
 * or a function (`title => title.toUpperCase()`)
 */
export type SeoTitleTemplate = string | ((title: string) => string);

/**
 * The `twitter:card` type
 */
export type SeoTwitterCard = 'summary' | 'summary_large_image' | 'app' | 'player';

/**
 * The image shared with a page (`og:image`, `twitter:image`)
 */
export interface SeoImage {
  /** Absolute URL, or a path resolved against the `origin` of `provideSeo()` */
  url: string;

  /** Alt text (`og:image:alt`, `twitter:image:alt`) */
  alt?: string;

  /** Its width in pixels (`og:image:width`) */
  width?: number;

  /** Its height in pixels (`og:image:height`) */
  height?: number;
}

/**
 * The metadata of a page, set per route with `Seo.data()` and app-wide with the `defaults` of `provideSeo()`.
 * A route inherits what its parent routes set; the deepest route that sets a value wins (`jsonLd` adds up instead).
 */
export interface PageSeo {
  /** The page title: the document title through the title template, `og:title` and `twitter:title` as is */
  title?: string;

  /**
   * Overrides the app's title template for this page; `false` uses the title as is (e.g. a home page
   * whose title already names the site)
   */
  titleTemplate?: SeoTitleTemplate | false;

  /** `description`, `og:description` and `twitter:description` */
  description?: string;

  /** `og:image` and `twitter:image`, with their alt text */
  image?: SeoImage;

  /**
   * `og:type`
   *
   * @default 'website'
   */
  type?: string;

  /** `og:locale`, e.g. `en_US` */
  locale?: string;

  /** The locales of the page's translations (`og:locale:alternate`), e.g. `['tr_TR']` */
  alternateLocales?: readonly string[];

  /**
   * The page in each of its languages, this one included (`<link rel="alternate" hreflang>`): paths resolved against
   * `origin`, or absolute URLs, by language tag, and `x-default` for everybody else, e.g.
   * `{ en: '/en/pricing', tr: '/pricing', 'x-default': '/pricing' }`. Set it on the page's own route: child routes
   * inherit it like the other fields.
   */
  alternates?: Readonly<Record<string, string>>;

  /**
   * `twitter:card`
   *
   * @default 'summary_large_image' with an image, 'summary' without
   */
  twitterCard?: SeoTwitterCard;

  /** `robots`, e.g. `'noindex'`; no tag when unset */
  robots?: string;

  /**
   * The canonical URL (and `og:url`) when it is not the page's own path: a path resolved against
   * `origin`, or an absolute URL. Query and fragment are dropped.
   */
  canonical?: string;

  /**
   * schema.org structured data, written as one `<script type="application/ld+json">`: a node, a list of
   * nodes, or a function of the active page that returns them (to build URLs from its `url`).
   *
   * Unlike the other fields, this one adds up: the defaults and every route on the active route chain
   * each contribute their nodes, joined in that order into one `@graph`. No nodes, no script.
   */
  jsonLd?: SeoJsonLd;
}

/**
 * One schema.org node, e.g. `{ '@type': 'Organization', name: 'Acme', url: 'https://example.com' }`.
 * Nodes are joined into one `@graph` with the `https://schema.org` context, so a node needs no `@context`.
 */
export interface SeoJsonLdNode {
  /** The schema.org type, e.g. `'Organization'`, `'WebSite'`, `'Article'` */
  '@type'?: string | readonly string[];

  /** The node's identifier, for references between nodes (`{ '@id': 'https://example.com/#org' }`) */
  '@id'?: string;

  readonly [property: string]: unknown;
}

/**
 * The structured data of a page ({@link PageSeo.jsonLd}): a node, a list of nodes, or a function of the
 * active page that returns either
 */
export type SeoJsonLd =
  | SeoJsonLdNode
  | readonly SeoJsonLdNode[]
  | ((page: ActivePageSeo) => SeoJsonLdNode | readonly SeoJsonLdNode[]);

/**
 * Options of `provideSeo()`
 */
export interface SeoOptions {
  /**
   * Where the site is served, e.g. `https://example.com` (with the base path, if the app has one):
   * the canonical URL and `og:url` are this origin plus the route's path, without query and fragment.
   *
   * A signal when the origin is known only later, e.g. from a runtime config loaded at start: the head is
   * written again whenever it changes. While it is empty (`''`), the canonical URL, `og:url` and image
   * URLs are root-relative paths (`/pricing`); they become absolute once the origin is there.
   */
  origin: string | Signal<string>;

  /** `og:site_name` */
  siteName?: string;

  /** Turns page titles into document titles; a page can override it or opt out (`titleTemplate: false`) */
  titleTemplate?: SeoTitleTemplate;

  /** Metadata of every page, merged under what the routes set */
  defaults?: PageSeo;
}

/**
 * A page's metadata as resolved for the active route: the route's (and its parents') {@link PageSeo}
 * over the defaults, the page's path and its canonical URL. `jsonLd` is not part of it: it adds up over the
 * route chain instead of being overridden, and its function form receives this object.
 */
export interface ActivePageSeo extends Omit<PageSeo, 'jsonLd'> {
  /** The path of the active URL, without query and fragment */
  path: string;

  /** The page's canonical URL, absolute and without query and fragment: what `<link rel="canonical">` and `og:url` hold */
  url: string;
}
