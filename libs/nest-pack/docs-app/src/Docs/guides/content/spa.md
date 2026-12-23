## A single-page app from the service's origin

`createSpaController(options)` serves a single-page app's build (Angular, React, …) from the service itself, the NestJS counterpart of go-kit's `spa`. A sign-in UI served by its identity provider is the typical case: its pages share the provider's cookies and origin.

- The app's pages (`paths`) answer with the build's `index.html`: `Cache-Control: no-store`, a strict `Content-Security-Policy` and `Referrer-Policy: no-referrer` (a reset link's token in the page's address goes nowhere else)
- While the build has no `index.html`, the pages answer **503** with the `unavailable` page and the error is logged, so a service deployed without its UI says so
- `assets()` serves the build's files with `express.static`: names with a content hash cached for a year as `immutable`, others revalidated, never a folder's `index.html`, `.html` files with the page headers; other paths go on to the routes

```typescript
import { join } from 'node:path';

import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createSpaController } from '@telperion/nest-pack/spa';

export const WebController = createSpaController({
  root: join(import.meta.dirname, 'public', 'web'),
  paths: ['sign-in', 'sign-up', 'consent'],
});

@Module({ controllers: [WebController] })
export class AppModule {}

await bootstrapService(AppModule, { title: 'Accounts', description: '…', defaultPort: 3000, handlers: [WebController.assets()] });
```

`paths` takes what `@Get()` takes. `'{*path}'` makes every path a page; register the controller after the API's controllers then, and know that a missing asset answers with the page too.

## Changing the page per request

`transform(html, request, ...dependencies)` changes `index.html` before it is sent, e.g. to theme the page with a tenant's colours. `transform` and `unavailable` receive the `inject` providers, like a factory provider's `useFactory`. `index.html` is read on every request, so a new build needs no restart.

```typescript
export const WebController = createSpaController({
  root,
  paths: ['sign-in', 'consent'],
  inject: [Brandings, Pages],
  transform: (html, request, brandings: Brandings) => html.replace('</head>', `${brandings.style(request)}</head>`),
  unavailable: (_request, _brandings: Brandings, pages: Pages) => pages.error('Signing in is not available right now.'),
  decorators: [ApiExcludeController()],
});
```

## A 404 page for browsers

An address that is no page and no route answers Nest's JSON 404, a dead end for a person who opened it. `createNotFoundFilter(options)` answers such a request with an HTML page when it prefers HTML to JSON, as a browser's does. Scripts (`*/*`, `application/json`) keep the JSON, also a route's own `NotFoundException` body.

```typescript
import { APP_FILTER } from '@nestjs/core';
import { createNotFoundFilter } from '@telperion/nest-pack/spa';

export const NotFoundFilter = createNotFoundFilter({
  inject: [Pages],
  page: (request, pages: Pages) => pages.notFound(),
});

@Module({
  controllers: [WebController],
  providers: [Pages, { provide: APP_FILTER, useClass: NotFoundFilter }],
})
export class AppModule {}
```

The page has status 404 and the same headers as the app's pages; `contentSecurityPolicy` and `headers` change them for this page only. When `page` fails, the error is logged and the browser gets the JSON. The filter also works in a service without a SPA controller.

## Which files are cached for good

A file may be `immutable` only when its name changes with its content. `assets()` recognises the hashes common builders write:

| Builder | Example |
| --- | --- |
| Angular, esbuild | `chunk-GST6CRB7.js` |
| Vite, Rollup | `index-BkX3_a9Z.js` |
| webpack | `main.8d3f1a2b.js`, `6ce24c58023cc2f8fd88.svg` |

Every other file (`icon.svg`, `main.js` of a development build, `inter-latin-wght-normal.woff2`) gets `Cache-Control: no-cache`: browsers keep it, but ask on each use whether it changed (**304**). In doubt a name is not hashed, so a few of Vite's hashes that look like words are revalidated too. `isHashed` takes the decision over; it receives the file's path in `root`:

```typescript
export const WebController = createSpaController({
  root,
  paths: ['sign-in'],
  isHashed: file => createSpaController.isHashed(file) || file.startsWith('fonts/v2/'),
});
```

## Headers and caching

| Option | Default |
| --- | --- |
| `contentSecurityPolicy` | `createSpaController.CONTENT_SECURITY_POLICY`: scripts, styles, fonts, images and requests from this origin only (images also as `data:`), inline styles allowed (Angular's component styles), never framed, forms post to this origin only, no plugins |
| `headers` | More headers of the pages, or other values of `Cache-Control`, `Referrer-Policy` and `Content-Security-Policy` |
| `isHashed` | `createSpaController.isHashed`: the names Angular, esbuild, Vite, Rollup and webpack give; `() => true` gives every file the caching of `assets` |
| `assets` | Options of `express.static`, over `index: false`, `immutable` and `maxAge: '365d'` (these two for hashed names); its `setHeaders` runs last, for every file |
| `decorators` | More decorators of the controller, e.g. `ApiExcludeController()` of `@nestjs/swagger` |

The controller's `headers` holds the headers its pages get. The entry point needs `express` (with `@nestjs/platform-express`).
