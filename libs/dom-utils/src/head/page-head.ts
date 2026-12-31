/**
 * The image shared with a page (`og:image`, `twitter:image`)
 */
export interface HeadImage {
  /** An absolute URL, or a path resolved against the page's `origin` */
  readonly url: string;
  /** What the image shows, for people who cannot see it */
  readonly alt?: string;
  /** Its width in pixels; with the height, a link preview can be laid out before the image is loaded */
  readonly width?: number;
  /** Its height in pixels */
  readonly height?: number;
}

/**
 * One schema.org node, e.g. `{ '@type': 'Organization', name: 'Acme', url: 'https://example.com' }`. Nodes are joined
 * into one `@graph` with the `https://schema.org` context, so a node needs no `@context`.
 */
export interface JsonLdNode {
  /** The schema.org type, e.g. `'Organization'`, `'WebSite'`, `'Article'` */
  readonly '@type'?: string | readonly string[];
  /** The node's identifier, for references between nodes (`{ '@id': 'https://example.com/#org' }`) */
  readonly '@id'?: string;
  readonly [property: string]: unknown;
}

/**
 * What a page says about itself in its `<head>`, for {@link headTags}. Only what is given gets a tag.
 */
export interface PageHead {
  /** The document title, and the title of a shared link unless `shareTitle` is given */
  readonly title?: string;
  /** The title of a shared link (`og:title`, `twitter:title`), e.g. the page's without the site's name *(default `title`)* */
  readonly shareTitle?: string;
  /** `description`, `og:description` and `twitter:description` */
  readonly description?: string;
  /** Where the site is served, e.g. `https://example.com` (with the base path, if any); paths are resolved against it */
  readonly origin?: string;
  /**
   * The page's canonical address (`<link rel="canonical">`, `og:url`): a path or an absolute URL, without query and
   * fragment. Without it neither tag is written, e.g. for one file that serves several addresses.
   */
  readonly path?: string;
  /** `og:site_name` */
  readonly siteName?: string;
  /** `og:type` *(default `'website'`)* */
  readonly type?: string;
  /** `og:locale`, e.g. `en_US` */
  readonly locale?: string;
  /** The locales of the page's translations (`og:locale:alternate`), e.g. `['tr_TR']` */
  readonly alternateLocales?: readonly string[];
  /**
   * The page in each of its languages, this one included (`<link rel="alternate" hreflang>`): paths or absolute URLs by
   * language tag, and `x-default` for everybody else, e.g. `{ en: '/en', tr: '/', 'x-default': '/' }`
   */
  readonly alternates?: Readonly<Record<string, string>>;
  /** `og:image` and `twitter:image`, with their alt text and size */
  readonly image?: HeadImage;
  /** `twitter:card` *(default `'summary_large_image'` with an image, `'summary'` without)* */
  readonly twitterCard?: 'summary' | 'summary_large_image' | 'app' | 'player';
  /** `robots`, e.g. `'noindex'` */
  readonly robots?: string;
  /** schema.org structured data, joined into one `@graph` in one script */
  readonly jsonLd?: JsonLdNode | readonly JsonLdNode[];
}
