# @telperion/ng-pack/seo

Keeps the document head in step with the active route: title, meta description, Open Graph and Twitter card tags, `robots`, and the canonical URL. Works while prerendering, on the server and after client-side navigation with hydration.

## Features

- 🧭 **Per-route metadata** — `Seo.data({ … })` in route `data`, type-checked without `satisfies`
- 🌳 **Inherited** — a route inherits what its parents set; the deepest route that sets a value wins, over app-wide `defaults`
- 🏷️ **Title template** — `'%s · Acme'` or a function; a page can override it or opt out (`titleTemplate: false`)
- 🔗 **Canonical URL and `og:url`** — `origin` + the route's path, without query and fragment; exactly one `<link rel="canonical">`, the prerendered one is reused
- 🧹 **No leftovers** — a tag the next page leaves unset (`og:image`, `robots`, …) is removed on navigation
- 🖥️ **SSR and prerendering** — writes through `DOCUMENT`, `Title` and `Meta`, never `window`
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

The active page is also a signal, e.g. for JSON-LD or breadcrumbs:

```ts
readonly page = inject(Seo).page; // Signal<ActivePageSeo | undefined>
```

## API Reference

### `provideSeo(options: SeoOptions): EnvironmentProviders`

Registers the `Seo` service and starts it with the app (no `provideAppInitializer` needed).

| Option | Type | Description |
| --- | --- | --- |
| `origin` | `string` | Where the site is served (with the base path, if any); canonical URL, `og:url` and relative image URLs are built from it |
| `siteName` | `string` | `og:site_name`; also the title of a page that sets none |
| `titleTemplate` | `string \| (title: string) => string` | `%s` is replaced by the page title |
| `defaults` | `PageSeo` | Metadata of every page, under what the routes set |

### `PageSeo`

| Field | Writes | Description |
| --- | --- | --- |
| `title` | `<title>`, `og:title`, `twitter:title` | The document title goes through the title template; the share titles do not |
| `titleTemplate` | | Overrides the app's template; `false` uses the title as is |
| `description` | `description`, `og:description`, `twitter:description` | |
| `image` | `og:image`, `og:image:alt`, `twitter:image`, `twitter:image:alt` | `{ url, alt? }`; a path is resolved against `origin` |
| `type` | `og:type` | Default `'website'` |
| `locale` | `og:locale` | e.g. `en_US` |
| `twitterCard` | `twitter:card` | Default `'summary_large_image'` with an image, `'summary'` without |
| `robots` | `robots` | e.g. `'noindex'`; no tag when unset |
| `canonical` | `<link rel="canonical">`, `og:url` | A path or absolute URL when the canonical page is another one; default is the route's path |

### `Seo`

| Member | Description |
| --- | --- |
| `static data(page: PageSeo): Data` | Route data holding the page's metadata |
| `static dataKey` | The symbol `Seo.data()` stores the metadata under |
| `page: Signal<ActivePageSeo \| undefined>` | The active page's resolved metadata and `path`; `undefined` until the first navigation ends |

## Notes

- The service owns the tags listed above: a tag with the same `name`/`property` in `index.html` is updated, or removed when the page has no value for it. Put site-wide values in `defaults`, not in `index.html`.
- Set titles with `Seo.data()`, not the route's `title`: Angular's own `TitleStrategy` would write the route title as well.
- A page with no title (and no `defaults.title`) gets `siteName` as its title; without a `siteName` the title is left as it is.
