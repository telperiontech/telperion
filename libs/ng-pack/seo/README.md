# @telperion/ng-pack/seo

Keeps the document head in step with the active route: title, meta description, Open Graph and Twitter card tags, `robots`, the canonical URL and schema.org structured data (JSON-LD). Works while prerendering, on the server and after client-side navigation with hydration.

## Features

- 🧭 **Per-route metadata** — `Seo.data({ … })` in route `data`, type-checked without `satisfies`
- 🌳 **Inherited** — a route inherits what its parents set; the deepest route that sets a value wins, over app-wide `defaults`
- 🏷️ **Title template** — `'%s · Acme'` or a function; a page can override it or opt out (`titleTemplate: false`)
- 🔗 **Canonical URL and `og:url`** — `origin` + the route's path, without query and fragment; exactly one `<link rel="canonical">`, the prerendered one is reused
- 🧩 **Structured data** — schema.org JSON-LD nodes from the defaults and every route on the chain, joined into one `@graph` in one owned `<script type="application/ld+json">`, escaped for safe embedding
- 🌍 **Translations** — `alternates` writes one `<link rel="alternate" hreflang>` per language, `alternateLocales` the matching `og:locale:alternate`
- 🧹 **No leftovers** — a tag the next page leaves unset (`og:image`, `robots`, …) is removed on navigation
- 🖥️ **SSR and prerendering** — writes through `DOCUMENT`, never `window`
- 🌐 **Origin from runtime config** — `origin` may be a signal, and the options may come from a function that `inject()`s services; every URL is written again when the origin changes
- ⚡ **Reactive** — the active page is a signal derived from router events; one effect writes the head

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/seo`. It needs `@angular/router`.

```bash
npm install @telperion/ng-pack
```

## Usage

```ts
// app.config.ts
import { provideSeo } from '@telperion/ng-pack/seo';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideSeo({
      origin: 'https://example.com',
      siteName: 'Acme',
      titleTemplate: '%s · Acme',
      defaults: {
        description: 'Acme makes tools for makers.',
        locale: 'en_US',
        image: { url: '/og.png', alt: 'The Acme logo' },
      },
    }),
  ],
};
```

```ts
// app.routes.ts
import { Seo } from '@telperion/ng-pack/seo';

export const routes: Routes = [
  { path: '', component: HomePage, data: Seo.data({ title: 'Acme — tools for makers', titleTemplate: false }) },
  { path: 'pricing', component: PricingPage, data: Seo.data({ title: 'Pricing', description: 'Plans for every team.' }) },
  {
    path: 'blog',
    data: Seo.data({ type: 'article' }),
    children: [
      { path: '', component: BlogPage, data: Seo.data({ title: 'Blog' }) },
      { path: ':slug', component: PostPage, data: Seo.data({ title: 'Post', image: { url: '/blog/og.png', alt: 'Acme blog' } }) },
    ],
  },
  // other route data next to it
  { path: 'drafts', component: DraftsPage, data: { ...Seo.data({ title: 'Drafts', robots: 'noindex' }), role: 'editor' } },
];
```

`/pricing?plan=pro#faq` then has this head:

```html
<title>Pricing · Acme</title>
<meta name="description" content="Plans for every team.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Acme">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="Pricing">
<meta property="og:description" content="Plans for every team.">
<meta property="og:url" content="https://example.com/pricing">
<meta property="og:image" content="https://example.com/og.png">
<meta property="og:image:alt" content="The Acme logo">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Pricing">
<meta name="twitter:description" content="Plans for every team.">
<meta name="twitter:image" content="https://example.com/og.png">
<meta name="twitter:image:alt" content="The Acme logo">
<link rel="canonical" href="https://example.com/pricing">
```

### Structured data (JSON-LD)

`jsonLd` takes one schema.org node, a list of nodes, or a function of the active page (`ActivePageSeo`) that returns either. The function form builds absolute URLs from the page's canonical `url`:

```ts
provideSeo({
  origin: 'https://example.com',
  siteName: 'Acme',
  defaults: {
    jsonLd: [
      { '@type': 'Organization', '@id': 'https://example.com/#org', name: 'Acme', url: 'https://example.com/' },
      { '@type': 'WebSite', name: 'Acme', url: 'https://example.com/', publisher: { '@id': 'https://example.com/#org' } },
    ],
  },
});

export const routes: Routes = [
  {
    path: 'app',
    component: AppPage,
    data: Seo.data({
      title: 'The Acme app',
      jsonLd: page => ({
        '@type': 'SoftwareApplication',
        name: 'Acme',
        url: page.url,
        applicationCategory: 'BusinessApplication',
        offers: { '@type': 'Offer', url: page.url },
      }),
    }),
  },
];
```

`/app` then has one script with every node, the defaults first:

```html
<script type="application/ld+json" data-telperion-seo="">{"@context":"https://schema.org","@graph":[{"@type":"Organization",…},{"@type":"WebSite",…},{"@type":"SoftwareApplication","name":"Acme","url":"https://example.com/app",…}]}</script>
```

Unlike the other fields, `jsonLd` **adds up** instead of being overridden: the defaults and every route on the active route chain (root first) each contribute their nodes. Site-wide nodes (`Organization`, `WebSite`) stay on every page, a section route adds its own (`Blog`), and the page adds the deepest one (`BlogPosting`) — the way schema.org graphs are meant to be built. A page that should drop the site-wide nodes cannot; keep such nodes out of `defaults` and set them on the routes that need them.

- The service owns exactly one script, marked with `data-telperion-seo`: it is written on the server (prerendered HTML has it), reused after hydration, updated on navigation, and removed when the page has no nodes. JSON-LD scripts in `index.html` without that attribute are never touched.
- The JSON is escaped for embedding: `<`, `>`, `&`, U+2028 and U+2029 become `\u` escapes, so a value holding `</script>` cannot end the tag. The parsed data is unchanged.
- Nodes need no `@context`: the graph carries `https://schema.org`.

### Translations

List the page in each of its languages, this one included, with `x-default` for everybody else:

```ts
Seo.data({
  title: 'Pricing',
  locale: 'en_US',
  alternateLocales: ['tr_TR'],
  alternates: { en: '/en/pricing', tr: '/pricing', 'x-default': '/pricing' },
});
```

### An origin known only at runtime

`origin` may be a `Signal<string>`, and `provideSeo()` also takes a function that returns the options. The function is called once, in an injection context, when the service starts (in an environment initializer, before app initializers run), so it can `inject()` services. Together they let the origin come from a runtime config that is loaded later, e.g. by `provideRuntimeConfig()` of `@telperion/ng-pack/runtime-config`:

```ts
// app-config.ts
export const AppConfig = defineRuntimeConfig<{ siteUrl: string }>({
  normalize: raw => ({ siteUrl: String((raw as { siteUrl?: unknown } | undefined)?.siteUrl ?? '') }),
});

// app.config.ts
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideRuntimeConfig(AppConfig),
    provideSeo(() => {
      const config = inject(AppConfig);

      return { origin: computed(() => config.value()?.siteUrl ?? ''), siteName: 'Example' };
    }),
  ],
};
```

- Every URL derived from the origin follows it: `<link rel="canonical">`, `og:url`, `og:image`/`twitter:image` built from a path, `Seo.page().url`, and so every JSON-LD node a `jsonLd` function builds from `page.url`. When the origin changes, the head is written again.
- While the origin is empty (`''`, e.g. before the config has loaded), those URLs are root-relative paths (`/pricing`, `/og.png`); nothing throws. They become absolute as soon as the origin is there.
- On the server and while prerendering, give the server its config up front (`provideRuntimeConfigSource()`), so the origin is known when the service starts and the rendered HTML holds absolute URLs.
- A fixed string keeps working as before: `provideSeo({ origin: 'https://example.com', … })`.

### The active page

The active page is also a signal, e.g. for breadcrumbs:

```ts
readonly page = inject(Seo).page; // Signal<ActivePageSeo | undefined>
```

## API Reference

### `provideSeo(options: SeoOptions | (() => SeoOptions)): EnvironmentProviders`

Registers the `Seo` service and starts it with the app (no `provideAppInitializer` needed). A function is called once in an injection context when the service starts, so it may `inject()` services.

| Option | Type | Description |
| --- | --- | --- |
| `origin` | `string \| Signal<string>` | Where the site is served (with the base path, if any); canonical URL, `og:url` and relative image URLs are built from it. A signal is followed: the head is written again when it changes; while it is empty, those URLs are root-relative |
| `siteName` | `string` | `og:site_name`; also the title of a page that sets none |
| `titleTemplate` | `string \| (title: string) => string` | `%s` is replaced by the page title |
| `defaults` | `PageSeo` | Metadata of every page, under what the routes set |

### `PageSeo`

| Field | Writes | Description |
| --- | --- | --- |
| `title` | `<title>`, `og:title`, `twitter:title` | The document title goes through the title template; the share titles do not |
| `titleTemplate` | | Overrides the app's template; `false` uses the title as is |
| `description` | `description`, `og:description`, `twitter:description` | |
| `image` | `og:image` with `:alt`, `:width` and `:height`, `twitter:image`, `twitter:image:alt` | `{ url, alt?, width?, height? }`; a path is resolved against `origin` |
| `type` | `og:type` | Default `'website'` |
| `locale` | `og:locale` | e.g. `en_US` |
| `alternateLocales` | `og:locale:alternate` | The locales of the page's translations, e.g. `['tr_TR']` |
| `alternates` | `<link rel="alternate" hreflang>` | Paths or absolute URLs by language tag, the page's own included, and `x-default`; set it on the page's own route, as child routes inherit it |
| `twitterCard` | `twitter:card` | Default `'summary_large_image'` with an image, `'summary'` without |
| `robots` | `robots` | e.g. `'noindex'`; no tag when unset |
| `canonical` | `<link rel="canonical">`, `og:url` | A path or absolute URL when the canonical page is another one; default is the route's path |
| `jsonLd` | `<script type="application/ld+json" data-telperion-seo>` | `SeoJsonLdNode`, `SeoJsonLdNode[]` or `(page: ActivePageSeo) => SeoJsonLdNode \| SeoJsonLdNode[]`; adds up over defaults and the route chain into one `@graph` |

### `Seo`

| Member | Description |
| --- | --- |
| `static data(page: PageSeo): Data` | Route data holding the page's metadata |
| `static dataKey` | The symbol `Seo.data()` stores the metadata under |
| `page: Signal<ActivePageSeo \| undefined>` | The active page's resolved metadata (without `jsonLd`), its `path` and its absolute canonical `url`; `undefined` until the first navigation ends |

### `ActivePageSeo`

`PageSeo` without `jsonLd`, resolved for the active route, plus `path` (the active path, without query and fragment) and `url` (the absolute canonical URL, as in `<link rel="canonical">` and `og:url`).

### `SeoJsonLdNode`

One schema.org node: an object with an optional `@type` and `@id` and any other properties.

## Notes

- The service owns the tags listed above: a tag with the same `name`/`property` in `index.html` is updated, or removed when the page has no value for it. Put site-wide values in `defaults`, not in `index.html`. Image sizes, `og:locale:alternate` and `hreflang` links of `index.html` stay until a page sets its own.
- The tags come from [`@telperion/dom-utils/head`](../../dom-utils/README.md#headtags-headhtml-and-writehead), which also works without Angular, e.g. in a build script.
- Set titles with `Seo.data()`, not the route's `title`: Angular's own `TitleStrategy` would write the route title as well.
- A page with no title (and no `defaults.title`) gets `siteName` as its title; without a `siteName` the title is left as it is.
