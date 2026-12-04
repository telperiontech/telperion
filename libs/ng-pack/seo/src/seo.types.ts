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
}

/**
 * The metadata of a page, set per route with `Seo.data()` and app-wide with the `defaults` of `provideSeo()`.
 * A route inherits what its parent routes set; the deepest route that sets a value wins.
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
}

/**
 * Options of `provideSeo()`
 */
export interface SeoOptions {
  /**
   * Where the site is served, e.g. `https://example.com` (with the base path, if the app has one):
   * the canonical URL and `og:url` are this origin plus the route's path, without query and fragment
   */
  origin: string;

  /** `og:site_name` */
  siteName?: string;

  /** Turns page titles into document titles; a page can override it or opt out (`titleTemplate: false`) */
  titleTemplate?: SeoTitleTemplate;

  /** Metadata of every page, merged under what the routes set */
  defaults?: PageSeo;
}

/**
 * A page's metadata as resolved for the active route: the route's (and its parents') {@link PageSeo}
 * over the defaults, and the page's path
 */
export interface ActivePageSeo extends PageSeo {
  /** The path of the active URL, without query and fragment */
  path: string;
}
