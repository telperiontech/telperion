import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, isSignal, type Signal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { type ActivatedRouteSnapshot, type Data, NavigationEnd, Router } from '@angular/router';
import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';
import { filter, map } from 'rxjs';

import { SEO_OPTIONS } from './seo-options';
import type { ActivePageSeo, PageSeo, SeoJsonLd, SeoJsonLdNode, SeoOptions } from './seo.types';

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
  /** The JSON-LD script's text, `undefined` when the page has no nodes */
  readonly jsonLd: string | undefined;
}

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
 * Works while prerendering and on the server: it writes through `DOCUMENT`, `Title` and `Meta`.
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
  readonly #title = inject(Title);
  readonly #meta = inject(Meta);
  readonly #document = inject(DOCUMENT);
  readonly #options = inject(SEO_OPTIONS);

  /** The site's origin as a signal, whichever form the options give it in */
  readonly #origin: Signal<string> = Seo.originSignal(this.#options.origin);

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

    return navigation && page && Seo.head(this.#options, this.#origin(), page, navigation.levels);
  });

  /** Writes the head of every page; the only place the document is changed */
  protected readonly headSync = effect(() => {
    const head = this.#head();

    if (head) this.#write(head);
  });

  #write({ title, canonical, tags, jsonLd }: SeoHead): void {
    if (title !== undefined) this.#title.setTitle(title);

    tags.forEach(({ attr, key, content }) => {
      const selector = `${attr}="${key}"`;

      if (content === undefined) this.#meta.removeTag(selector);
      else this.#meta.updateTag({ [attr]: key, content }, selector);
    });

    Seo.canonicalLink(this.#document).setAttribute('href', canonical);
    Seo.writeJsonLd(this.#document, jsonLd);
  }

  /**
   * Both forms of the origin as one signal: a signal as is, a string as a signal that keeps it.
   * (Not `signalize()` of `@telperion/ng-pack/utils`: that entry point's barrel does not load on the server.)
   */
  private static originSignal(origin: string | Signal<string>): Signal<string> {
    return isSignal(origin) ? origin : signal(origin).asReadonly();
  }

  /** The attribute that marks the JSON-LD script the service owns */
  private static readonly jsonLdAttribute = 'data-telperion-seo';

  /** The metadata of each level of the page: the defaults, then each route from the root to the deepest active one */
  private static navigation(defaults: PageSeo | undefined, root: ActivatedRouteSnapshot, url: string): SeoNavigation {
    return {
      levels: [defaults, ...Seo.leaf(root).pathFromRoot.map(route => route.data[Seo.dataKey] as PageSeo | undefined)].map(
        level => level ?? {},
      ),
      path: Seo.withoutQuery(url),
    };
  }

  /** The page's metadata: each level over the one before; `jsonLd` is left out, it adds up instead (see {@link Seo.jsonLd}) */
  private static resolve(origin: string, { levels, path }: SeoNavigation): ActivePageSeo {
    const page = levels.reduce<PageSeo>((resolved, { jsonLd: _, ...level }) => ({ ...resolved, ...level }), {});

    return { ...page, path, url: Seo.withoutQuery(Seo.absolute(origin, page.canonical ?? path)) };
  }

  private static leaf(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
    return route.firstChild ? Seo.leaf(route.firstChild) : route;
  }

  private static head(options: SeoOptions, origin: string, page: ActivePageSeo, levels: readonly PageSeo[]): SeoHead {
    const shareTitle = page.title ?? options.siteName;
    const { url } = page;
    const image = page.image && { url: Seo.absolute(origin, page.image.url), alt: page.image.alt };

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
      jsonLd: Seo.jsonLd(levels, page),
    };
  }

  /** The nodes of every level joined into one schema.org graph, as script text; `undefined` without nodes */
  private static jsonLd(levels: readonly PageSeo[], page: ActivePageSeo): string | undefined {
    const graph = levels.flatMap(level => Seo.jsonLdNodes(level.jsonLd, page));

    return graph.length ? Seo.scriptJson({ '@context': 'https://schema.org', '@graph': graph }) : undefined;
  }

  /** Any form of `jsonLd` as a list of nodes: a function is called with the page, a node becomes a list of one */
  private static jsonLdNodes(jsonLd: SeoJsonLd = [], page: ActivePageSeo): readonly SeoJsonLdNode[] {
    return [typeof jsonLd === 'function' ? jsonLd(page) : jsonLd].flat();
  }

  /**
   * JSON that is safe as the text of a `<script>`: `<`, `>` and `&` (and the line separators JavaScript
   * once rejected) are written as `\u` escapes, so a value holding `</script>` or `<!--` cannot end the tag
   */
  private static scriptJson(value: unknown): string {
    return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
  }

  private static applyTemplate(title: string, template: PageSeo['titleTemplate']): string {
    if (!template) return title;

    return typeof template === 'function' ? template(title) : template.replace('%s', title);
  }

  /** An absolute URL as is; a path appended to the origin (a root-relative path while the origin is empty) */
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

  /**
   * Keeps the document's one owned JSON-LD script in step: the first one found gets the text (others are
   * removed), a new one is made when there is none, and none is left when there is no text
   */
  private static writeJsonLd(document: Document, json: string | undefined): void {
    const [script, ...duplicates] = Array.from(
      document.head.querySelectorAll<HTMLScriptElement>(`script[type="application/ld+json"][${Seo.jsonLdAttribute}]`),
    );

    duplicates.forEach(duplicate => duplicate.remove());

    if (json === undefined) script?.remove();
    else (script ?? Seo.jsonLdScript(document)).textContent = json;
  }

  private static jsonLdScript(document: Document): HTMLScriptElement {
    const created = document.createElement('script');

    created.setAttribute('type', 'application/ld+json');
    created.setAttribute(Seo.jsonLdAttribute, '');

    return document.head.appendChild(created);
  }
}
