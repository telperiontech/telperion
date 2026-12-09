## A single-page app from the service's origin

`createSpaController(options)` serves a single-page app's build (Angular, React, …) from the service itself, the NestJS counterpart of go-kit's `spa`. A sign-in UI served by its identity provider is the typical case: its pages share the provider's cookies and origin.

- The app's pages (`paths`) answer with the build's `index.html`: `Cache-Control: no-store`, a strict `Content-Security-Policy` and `Referrer-Policy: no-referrer` (a reset link's token in the page's address goes nowhere else)
- While the build has no `index.html`, the pages answer **503** with the `unavailable` page and the error is logged, so a service deployed without its UI says so
- `assets()` serves the build's files with `express.static`: cached for a year as `immutable` (their names carry a content hash), never a folder's `index.html`, `.html` files with the page headers; other paths go on to the routes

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

## Headers and caching

| Option | Default |
| --- | --- |
| `contentSecurityPolicy` | `createSpaController.CONTENT_SECURITY_POLICY`: scripts, styles, fonts, images and requests from this origin only (images also as `data:`), inline styles allowed (Angular's component styles), never framed, forms post to this origin only, no plugins |
| `headers` | More headers of the pages, or other values of `Cache-Control`, `Referrer-Policy` and `Content-Security-Policy` |
| `assets` | Options of `express.static`, over `index: false`, `immutable` and `maxAge: '365d'` |
| `decorators` | More decorators of the controller, e.g. `ApiExcludeController()` of `@nestjs/swagger` |

The controller's `headers` holds the headers its pages get. The entry point needs `express` (with `@nestjs/platform-express`).
