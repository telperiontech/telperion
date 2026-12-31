import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type ActivatedRouteSnapshot, type Data, NavigationEnd, Router } from '@angular/router';
import type { HeadTag } from '@telperion/dom-utils/head/head-tag';
import { headTags } from '@telperion/dom-utils/head/head-tags';
import { headUrl } from '@telperion/dom-utils/head/head-url';
import { writeHead } from '@telperion/dom-utils/head/write-head';
import { signalize } from '@telperion/ng-pack/utils';
import { filter, map } from 'rxjs';

import { SEO_OPTIONS } from './seo-options';
import type { ActivePageSeo, PageSeo, SeoJsonLd, SeoJsonLdNode, SeoOptions } from './seo.types';

/** What a navigation hands the service: the metadata of the defaults and each active route, root first */
interface SeoNavigation {
  readonly levels: readonly PageSeo[];
  readonly path: string;
}

/**
 * Keeps the document head in step with the active route: title, `description`, `robots`, Open Graph and
 * Twitter card tags, one `<link rel="canonical">` and one `<script type="application/ld+json">` of schema.org
 * structured data. Activated by `provideSeo()`; routes set their
 * metadata with {@link Seo.data}.
 *
 * The tags the service owns are written for every page: a tag the active page leaves unset (an
 * `og:image`, a `robots`, the JSON-LD script) is removed, so nothing of the previous page stays after a
 * client-side navigation. JSON-LD scripts the app ships itself (without the `data-telperion-seo` attribute)
 * are left alone.
 * Works while prerendering and on the server: it writes through `DOCUMENT`. The tags and the writing come from
 * `@telperion/dom-utils/head`, which works without Angular.
 * The origin may be a signal: every URL derived from it (canonical, `og:url`, image URLs, the `url` that
 * JSON-LD functions receive) is written again when it changes.
 */
@Injectable({ providedIn: 'root' })
export class Seo {
  /** The key of a route's {@link PageSeo} in its `data` */
  static readonly dataKey: unique symbol = Symbol('seo');

  /**
   * Route data with the page's metadata, type-checked:
   *
   * ```ts
   * { path: 'pricing', component: PricingPage, data: Seo.data({ title: 'Pricing', description: '…' }) }
   * { path: 'admin', data: { ...Seo.data({ robots: 'noindex' }), role: 'admin' }, children: [...] }
   * ```
   *
   * @param page The page's metadata; child routes inherit it
   */
  static data(page: PageSeo): Data {
    return { [Seo.dataKey]: page };
  }

  readonly #router = inject(Router);
  readonly #document = inject(DOCUMENT);
  readonly #options = inject(SEO_OPTIONS);

  /** The site's origin as a signal, whichever form the options give it in */
  readonly #origin: Signal<string> = signalize(this.#options.origin);

  readonly #navigation: Signal<SeoNavigation | undefined> = toSignal(
    this.#router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(event => Seo.navigation(this.#options.defaults, this.#router.routerState.snapshot.root, event.urlAfterRedirects)),
    ),
    { initialValue: undefined },
  );

  /** The metadata of the active page, `undefined` until the first navigation ends */
  readonly page: Signal<ActivePageSeo | undefined> = computed(() => {
    const navigation = this.#navigation();

    return navigation && Seo.resolve(this.#origin(), navigation);
  });

  readonly #head = computed(() => {
    const navigation = this.#navigation();
    const page = this.page();

    return navigation && page && Seo.tags(this.#options, this.#origin(), page, navigation.levels);
  });

  /** Writes the head of every page; the only place the document is changed */
  protected readonly headSync = effect(() => {
    const head = this.#head();

    if (head) writeHead(this.#document, head);
  });

  /** The metadata of each level of the page: the defaults, then each route from the root to the deepest active one */
  private static navigation(defaults: PageSeo | undefined, root: ActivatedRouteSnapshot, url: string): SeoNavigation {
    return {
      levels: [defaults, ...Seo.leaf(root).pathFromRoot.map(route => route.data[Seo.dataKey] as PageSeo | undefined)].map(
        level => level ?? {},
      ),
      path: Seo.withoutQuery(url),
    };
  }

  /** The page's metadata: each level over the one before; `jsonLd` is left out, it adds up instead (see {@link Seo.jsonLdNodes}) */
  private static resolve(origin: string, { levels, path }: SeoNavigation): ActivePageSeo {
    const page = levels.reduce<PageSeo>((resolved, { jsonLd: _, ...level }) => ({ ...resolved, ...level }), {});

    return { ...page, path, url: Seo.withoutQuery(headUrl(origin, page.canonical ?? path)) };
  }

  private static leaf(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
    return route.firstChild ? Seo.leaf(route.firstChild) : route;
  }

  private static tags(options: SeoOptions, origin: string, page: ActivePageSeo, levels: readonly PageSeo[]): HeadTag[] {
    const { siteName } = options;

    return headTags({
      ...page,
      origin,
      path: page.url,
      siteName,
      title: page.title === undefined ? siteName : Seo.applyTemplate(page.title, page.titleTemplate ?? options.titleTemplate),
      shareTitle: page.title ?? siteName,
      jsonLd: levels.flatMap(level => Seo.jsonLdNodes(level.jsonLd, page)),
    });
  }

  /** Any form of `jsonLd` as a list of nodes: a function is called with the page, a node becomes a list of one */
  private static jsonLdNodes(jsonLd: SeoJsonLd = [], page: ActivePageSeo): readonly SeoJsonLdNode[] {
    return [typeof jsonLd === 'function' ? jsonLd(page) : jsonLd].flat();
  }

  private static applyTemplate(title: string, template: PageSeo['titleTemplate']): string {
    if (!template) return title;

    return typeof template === 'function' ? template(title) : template.replace('%s', title);
  }

  private static withoutQuery(url: string): string {
    return url.split(/[?#]/)[0];
  }
}
