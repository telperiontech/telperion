import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { type ActivatedRouteSnapshot, type Data, NavigationEnd, Router } from '@angular/router';
import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';
import { filter, map } from 'rxjs';

import { SEO_OPTIONS } from './seo-options';
import type { ActivePageSeo, PageSeo, SeoOptions } from './seo.types';

/** A `<meta>` tag the service owns: written when it has content, removed when it has none */
interface SeoTag {
  readonly attr: 'name' | 'property';
  readonly key: string;
  readonly content: string | undefined;
}

/** Everything the service writes into the document head for a page */
interface SeoHead {
  readonly title: string | undefined;
  readonly canonical: string;
  readonly tags: readonly SeoTag[];
}

/**
 * Keeps the document head in step with the active route: title, `description`, `robots`, Open Graph and
 * Twitter card tags, and one `<link rel="canonical">`. Activated by `provideSeo()`; routes set their
 * metadata with {@link Seo.data}.
 *
 * The tags the service owns are written for every page: a tag the active page leaves unset (an
 * `og:image`, a `robots`) is removed, so nothing of the previous page stays after a client-side navigation.
 * Works while prerendering and on the server: it writes through `DOCUMENT`, `Title` and `Meta`.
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
  readonly #title = inject(Title);
  readonly #meta = inject(Meta);
  readonly #document = inject(DOCUMENT);
  readonly #options = inject(SEO_OPTIONS);

  /** The metadata of the active page, `undefined` until the first navigation ends */
  readonly page: Signal<ActivePageSeo | undefined> = toSignal(
    this.#router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(event => Seo.resolve(this.#options.defaults, this.#router.routerState.snapshot.root, event.urlAfterRedirects)),
    ),
    { initialValue: undefined },
  );

  readonly #head = computed(() => {
    const page = this.page();

    return page && Seo.head(this.#options, page);
  });

  /** Writes the head of every page; the only place the document is changed */
  protected readonly headSync = effect(() => {
    const head = this.#head();

    if (head) this.#write(head);
  });

  #write({ title, canonical, tags }: SeoHead): void {
    if (title !== undefined) this.#title.setTitle(title);

    tags.forEach(({ attr, key, content }) => {
      const selector = `${attr}="${key}"`;

      if (content === undefined) this.#meta.removeTag(selector);
      else this.#meta.updateTag({ [attr]: key, content }, selector);
    });

    Seo.canonicalLink(this.#document).setAttribute('href', canonical);
  }

  /** The page's metadata: the defaults, then each route from the root to the deepest active one */
  private static resolve(defaults: PageSeo | undefined, root: ActivatedRouteSnapshot, url: string): ActivePageSeo {
    return Seo.leaf(root).pathFromRoot.reduce<ActivePageSeo>(
      (page, route) => ({ ...page, ...(route.data[Seo.dataKey] as PageSeo | undefined) }),
      { ...defaults, path: Seo.withoutQuery(url) },
    );
  }

  private static leaf(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
    return route.firstChild ? Seo.leaf(route.firstChild) : route;
  }

  private static head(options: SeoOptions, page: ActivePageSeo): SeoHead {
    const shareTitle = page.title ?? options.siteName;
    const url = Seo.withoutQuery(Seo.absolute(options.origin, page.canonical ?? page.path));
    const image = page.image && { url: Seo.absolute(options.origin, page.image.url), alt: page.image.alt };

    return {
      title: page.title === undefined ? options.siteName : Seo.applyTemplate(page.title, page.titleTemplate ?? options.titleTemplate),
      canonical: url,
      tags: [
        { attr: 'name', key: 'description', content: page.description },
        { attr: 'name', key: 'robots', content: page.robots },
        { attr: 'property', key: 'og:type', content: page.type ?? 'website' },
        { attr: 'property', key: 'og:site_name', content: options.siteName },
        { attr: 'property', key: 'og:locale', content: page.locale },
        { attr: 'property', key: 'og:title', content: shareTitle },
        { attr: 'property', key: 'og:description', content: page.description },
        { attr: 'property', key: 'og:url', content: url },
        { attr: 'property', key: 'og:image', content: image?.url },
        { attr: 'property', key: 'og:image:alt', content: image?.alt },
        { attr: 'name', key: 'twitter:card', content: page.twitterCard ?? (image ? 'summary_large_image' : 'summary') },
        { attr: 'name', key: 'twitter:title', content: shareTitle },
        { attr: 'name', key: 'twitter:description', content: page.description },
        { attr: 'name', key: 'twitter:image', content: image?.url },
        { attr: 'name', key: 'twitter:image:alt', content: image?.alt },
      ],
    };
  }

  private static applyTemplate(title: string, template: PageSeo['titleTemplate']): string {
    if (!template) return title;

    return typeof template === 'function' ? template(title) : template.replace('%s', title);
  }

  /** An absolute URL as is; a path appended to the origin */
  private static absolute(origin: string, url: string): string {
    if (/^[a-z][a-z\d+.-]*:/i.test(url)) return url;

    return `${withoutTrailingSlash(origin)}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  private static withoutQuery(url: string): string {
    return url.split(/[?#]/)[0];
  }

  /** The document's one canonical link: the first one found (others are removed), or a new one */
  private static canonicalLink(document: Document): HTMLLinkElement {
    const [link, ...duplicates] = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'));

    duplicates.forEach(duplicate => duplicate.remove());

    if (link) return link;

    const created = document.createElement('link');

    created.setAttribute('rel', 'canonical');

    return document.head.appendChild(created);
  }
}
