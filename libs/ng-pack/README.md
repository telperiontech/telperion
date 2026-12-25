# @telperion/ng-pack

[![npm version](https://img.shields.io/npm/v/@telperion/ng-pack.svg)](https://www.npmjs.com/package/@telperion/ng-pack)
[![npm downloads](https://img.shields.io/npm/dm/@telperion/ng-pack.svg)](https://www.npmjs.com/package/@telperion/ng-pack)
[![License](https://img.shields.io/npm/l/@telperion/ng-pack.svg)](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE)

A collection of Angular utilities and libraries

**Documentation:** [open-source.telperion.tr/ng-pack](https://open-source.telperion.tr/ng-pack)

**Try it:** [open the example in StackBlitz](https://stackblitz.com/github/telperiontech/telperion/tree/main/libs/ng-pack/example?file=src/app/app.ts): `localStorage` and a live event stream as signals.

## Installation

```bash
npm install @telperion/ng-pack
```

Works with **Angular 21 and 22**.

## Available Modules

### Common

**Import:** `@telperion/ng-pack/common`

Common Angular pipes and directives for key-value data structures (`Map`, `Set`, plain objects), template iteration, element observation and focus.

#### Key Features

- 🔑 `keys` pipe — extract keys from any key-value structure
- 📦 `values` pipe — extract values from any key-value structure
- 📋 `entries` pipe — extract entries as `{ key, value }` objects
- 🔁 `times` pipe — generate `[0, 1, ..., n-1]` array for repeating template blocks
- 💶 `money` pipe — an amount in minor units as money: `1900 | money: 'EUR'` is `€19.00`, `500 | money: 'JPY'` is `¥500`
- 📐 `tngObserveSize` directive — observe element size via `ResizeObserver` with signal-based API
- 🎯 `tngAutofocus` directive — focus an element once rendered (the next view of a menu) without stealing the focus from elsewhere
- � `*tngUnless` structural directive — render a template when the expression is falsy (inverse of `*ngIf`)
- �🗺️ Supports `Map`, `Set`, and plain objects
- 🎯 Full type inference with overloaded signatures
- 🛡️ Null-safe — returns `[]` for `null`/`undefined`

#### Quick Start

```typescript
import { Component } from '@angular/core';
import { EntriesPipe } from '@telperion/ng-pack/common';

@Component({
  selector: 'app-example',
  standalone: true,
  imports: [EntriesPipe],
  template: `
    @for (entry of user | entries; track entry.key) {
      <div>{{ entry.key }}: {{ entry.value }}</div>
    }
  `
})
export class ExampleComponent {
  user = { name: 'Alice', role: 'Admin' };
}
```

[Full documentation →](./common/README.md)

---

### Storage Signals

**Import:** `@telperion/ng-pack/storage-signals`

Angular signals-based wrapper for browser's localStorage, sessionStorage, and cookies with reactive updates.

#### Key Features

- 🚀 Signal-based API integrated with Angular's signal system
- 🔄 Reactive updates automatically synced across components
- 🎯 Nested property access using dot notation
- 🏪 Support for localStorage, sessionStorage, and cookies
- 🔑 Namespaced storage organization
- 🍪 Full cookie configuration (secure, sameSite, maxAge, etc.)
- 🔗 Cross-instance synchronization for cookie storage
- 🧩 `chrome.storage` (sync, local, session) as signals in extension pages, from `@telperion/ng-pack/storage-signals/chrome`

#### Quick Start

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideLocalStorage } from '@telperion/ng-pack/storage-signals';

export const appConfig: ApplicationConfig = {
  providers: [
    provideLocalStorage('my-app'),
  ]
};
```

```typescript
import { Component } from '@angular/core';
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';

@Component({
  selector: 'app-settings',
  template: `
    <div>
      <p>Theme: {{ theme() }}</p>
      <button (click)="theme.set('dark')">Dark Mode</button>
    </div>
  `
})
export class SettingsComponent {
  // Access nested properties with dot notation
  theme = localStorageSignal<string>('settings', 'ui.theme');
}
```

**Cookie Storage:**

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideCookieStorage } from '@telperion/ng-pack/storage-signals';

export const appConfig: ApplicationConfig = {
  providers: [
    provideCookieStorage('my-app', {
      secure: true,
      sameSite: 'strict',
      maxAge: 86400 // 24 hours
    }),
  ]
};
```

```typescript
import { Component } from '@angular/core';
import { cookieStorageSignal } from '@telperion/ng-pack/storage-signals';

@Component({
  selector: 'app-auth',
  template: `
    <div>
      @if (authToken()) {
        <button (click)="authToken.delete()">Logout</button>
      } @else {
        <button (click)="authToken.set('token123')">Login</button>
      }
    </div>
  `
})
export class AuthComponent {
  // Cookie with custom expiry
  authToken = cookieStorageSignal<string>('auth', 'token', {
    maxAge: 3600 // 1 hour
  });
}
```

[Full documentation →](./storage-signals/README.md)

---

### SSE Client

**Import:** `@telperion/ng-pack/sse-client`

Angular service for Server-Sent Events, built on [`@telperion/sse`](https://github.com/telperiontech/telperion/tree/main/libs/sse): over `fetch` (headers such as `Authorization`), with HttpClient-inspired interceptors and reconnection with `Last-Event-ID` resume.

#### Key Features

- 🔐 Over `fetch`, not `EventSource`: any header or `fetch` option, and the reason of a failure
- 🔗 Interceptors on every connection attempt, inside the injection context
- 🔄 Reconnection with `Last-Event-ID`, configurable with `withSseReconnect()`
- 🚀 Observable-based API (`start()`, `events()`, `connect()`), readable with `for await` too

#### Quick Start

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideSseClient, withSseInterceptors, withBaseInit } from '@telperion/ng-pack/sse-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideSseClient(
      withBaseInit({ credentials: 'include' }),
      withSseInterceptors(authInterceptor)
    ),
  ]
};
```

```typescript
import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { SseClient } from '@telperion/ng-pack/sse-client';
import { map } from 'rxjs';

@Component({
  selector: 'app-stock-ticker',
  template: `
    @if (update$ | async; as update) {
      <span>{{ update.symbol }}: {{ update.price }}</span>
    }
  `,
  imports: [AsyncPipe]
})
export class StockTickerComponent {
  private sseClient = inject(SseClient);

  update$ = this.sseClient.start('/api/stocks/stream').pipe(map(data => JSON.parse(data) as { symbol: string; price: number }));
}
```

[Full documentation →](./sse-client/README.md)

---

### Fetcher Signal

**Import:** `@telperion/ng-pack/fetcher-signal`

Reactive, signal-based HTTP fetcher for Angular built on top of `HttpClient` and Angular signals.

#### Key Features

- 🚦 Signal-first API — the result is a `Signal<T>` you read directly in templates
- 🔁 Reactive options — pass signals, observables, or promises and the request re-runs automatically
- 🛣️ Declarative `:name` path parameters and query parameters (`Record` or `HttpParams`)
- ⚠️ Built-in `error` and `loading` signals
- 🧯 `fallback` value used as initial state and on error
- ⏭️ `skip` option: no request while it is `true` (e.g. no ids, no call); the value stays `fallback`
- 🔄 Manual `reload()` to re-run the current request — returns a `Promise<void>` that resolves with the next response
- 📡 `reloadOn` option: re-runs the request on every emission of an `Observable` (e.g. server-sent events)
- ⏳ `loaded` promise — `await` the next response without subscribing to signals

#### Quick Start

```typescript
import { Component, computed, signal } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

interface User { id: number; name: string; }

@Component({
  selector: 'app-users',
  standalone: true,
  template: `
    <input [value]="search()" (input)="search.set($any($event.target).value)" />

    @if (users.loading()) {
      <p>Loading…</p>
    } @else {
      <ul>
        @for (user of users(); track user.id) {
          <li>{{ user.name }}</li>
        }
      </ul>
    }
  `
})
export class UsersComponent {
  search = signal('');

  users = fetcherSignal<User[]>({
    url: '/api/users',
    queryParams: computed(() => ({ q: this.search() })),
    fallback: []
  });
}
```

[Full documentation →](./fetcher-signal/README.md)

---

### Action Signal

**Import:** `@telperion/ng-pack/action-signal`

Mutations (POST, PATCH, DELETE, …) as signals: the counterpart of `fetcherSignal` for requests a user triggers.

#### Key Features

- 🚦 `pending`, `inputs`, `error`, `message`, `result` signals, and the last result as the signal's value
- 🔒 `exhaust` by default (no double submits); `concat`, `merge` and `switch` strategies
- 🔁 Reloads the given `fetcherSignal`s after a success, pending until they have their new values
- 🧩 One `request` returning an `Observable`/`Promise`; its context gives `http` and a `fetcher`, resolved only when read, so `getUserMedia` or a messenger request needs no `HttpClient`
- 🛡️ Returning a fetcher's `[error, value]` tuple does not compile, so a failed call never passes as a success
- 📝 `(tngValidSubmit)="invite.run($event)"` and `[tngResetOn]="invite.succeeded"` in template-driven forms
- 💬 `codes` and `messages` options: texts by the body's error `code` and by HTTP status for `message`, e.g. `{ LAST_OWNER: 'Keep one owner' }`, `{ 404: 'This board was deleted' }`
- 🧷 A run whose request succeeded still reloads and settles when a reload removes its component

#### Quick Start

```typescript
readonly remove = actionSignal({
  request: (userId: string, { http }) => http.delete<void>(`/api/members/${userId}`),
  reloads: [this.members],
});
```

```html
<button [disabled]="remove.inputs().includes(member.id)" (click)="remove.run(member.id)">Remove</button>
@if (remove.message(); as message) { <p role="alert">{{ message }}</p> }
```

[Full documentation →](./action-signal/README.md)

---

### HTTP

**Import:** `@telperion/ng-pack/http`

An interceptor for apps that talk to one or more APIs with an access token: `@@service/path` URLs, the bearer token, and one shared token refresh when it expires.

#### Key Features

- 🧭 `@@/path` (default service) and `@@billing/path` (named service); `@` for requests without the token
- 🔄 One refresh for every request failing with an expired token, then each is sent again
- 🚪 `end()` when the session can't be renewed
- 💤 The session is resolved on the first authenticated request, so it may itself send requests while it is constructed
- ⏳ Base URLs may be `Observable`s or `Promise`s (a runtime config still loading)
- 🪟 The token may come asynchronously too (a microfrontend host, an iframe, a worker); requests wait for it
- 🏷️ `apiHeadersInterceptor` adds headers from a signal (a tenant, an organization) to the requests of one service

#### Quick Start

```typescript
providers: [
  provideHttpClient(withInterceptors([apiInterceptor])),
  provideApi({ services: { '': 'https://api.example.com', billing: 'https://billing.example.com' }, auth: SessionService }),
]
```

[Full documentation →](./http/README.md)

---

### Pagination

**Import:** `@telperion/ng-pack/pagination`

The client side of `@telperion/nest-pack/pagination`: `PagedQuery` holds a list's search (debounced), its filters (the form's other values, e.g. a status select) and page (back to 1 on a new search or a changed filter) and gives them as `fetcherSignal` query parameters; `Page<T>` and `PageQuery` are the JSON shapes of the server's classes.

#### Quick Start

```typescript
protected readonly query = new PagedQuery();

protected readonly members = fetcherSignal<Page<Member> | null>({ url: '/api/members', queryParams: this.query.queryParams, fallback: null });
```

```html
<form role="search" (tngValueChange)="query.searches.next($event)">…</form>
<tui-pager [query]="query" [page]="members()" />
```

[Full documentation →](./pagination/README.md)

---

### Runtime Config

**Import:** `@telperion/ng-pack/runtime-config`

The deployed config of an app (`/environment.json`) as signals and an `Observable`, normalized by the app.

#### Quick Start

```typescript
export const AppConfig = defineRuntimeConfig<Env>({ normalize: raw => toEnv(raw) });

readonly apiBaseUrl = computed(() => inject(AppConfig).value()?.apiBaseUrl ?? '');

// app.config.server.ts (SSR/prerendering): the server gets its config without a fetch
provideRuntimeConfigSource(AppConfig, () => ({ apiBaseUrl: 'https://api.example.com' }));
```

[Full documentation →](./runtime-config/README.md)

---

### Seo

**Import:** `@telperion/ng-pack/seo`

Keeps the document head in step with the active route: title (with a template), description, Open Graph and Twitter card tags, `robots`, one canonical URL and schema.org JSON-LD. Per-route metadata in route `data`, inherited from parent routes; works with SSR and prerendering. The origin may be a signal (e.g. from a runtime config), and the options may come from a function that `inject()`s services.

#### Quick Start

```typescript
provideSeo({ origin: 'https://example.com', siteName: 'Acme', titleTemplate: '%s · Acme' });

{ path: 'pricing', component: PricingPage, data: Seo.data({ title: 'Pricing', description: 'Plans for every team.' }) }
```

[Full documentation →](./seo/README.md)

---

### MFE

**Import:** `@telperion/ng-pack/mfe`

Micro frontends in Angular over `@telperion/mfe`. `createNgMfe` turns an Angular app into a remote that any shell can mount, and `<tng-mfe-outlet>` mounts a remote of any framework inside a template.

```typescript
import { createNgMfe } from '@telperion/ng-pack/mfe';

export const bootstrap = createNgMfe<ShellContext>(App, ({ context }) => ({
  providers: [provideRouter(routes), { provide: SHELL, useValue: context }],
}));
```

[Full documentation →](./mfe/README.md)

### Analytics

**Import:** `@telperion/ng-pack/analytics`

Consent-gated, privacy-first analytics over `@telperion/analytics`. Nothing loads before the purposes a provider needs are granted, page views carry the route pattern instead of the URL, and the provider's cookies go when consent is taken back. Consent itself stays in the app.

#### Quick Start

```typescript
provideAnalytics(() => ({
  purposes: computed(() => ({ analytics: answer() === 'granted' })),
  providers: inject(AppConfig).value$.pipe(map(config => [config.gaMeasurementId && ga4({ id: config.gaMeasurementId })])),
}));

inject(AnalyticsService).track('plan_chosen', { plan: 'pro' });
```

[Full documentation →](./analytics/README.md)

---

### Router

**Import:** `@telperion/ng-pack/router`

Path and query parameters of the current route as signals: `''` while missing, and they follow the route when the router reuses the component for another URL. The active route's pattern (`/meetings/:id`), for reporting a page without its ids. View transition types for the router's `withViewTransitions`, by the routes a navigation goes between. `provideMemoryLocation()` keeps the router's history in memory instead of the address bar, e.g. for a browser extension's pages. `provideBasePathRouting()` keeps the router below a base path when the page holds more than one.

#### Quick Start

```typescript
readonly id = routeParam('id');      // :id of meetings/:id
readonly tab = queryParam('tab');    // ?tab=members
readonly page = routePattern();      // '/meetings/:id'

provideMemoryLocation()              // next to provideRouter(routes)

withViewTransitions(routeTransitionTypes({ '>settings': () => ['open'], 'settings>': () => ['close'] }));
```

[Full documentation →](./router/README.md)

---

### View transition

**Import:** `@telperion/ng-pack/view-transition`

A writable signal whose every write runs as a view transition that waits for Angular to render the new value, with types per change; a plain write where the browser has no view transitions.

#### Quick Start

```typescript
readonly editing = viewTransitionSignal(signal(false), { types: (_, editing) => [editing ? 'edit' : 'view'] });
// <button (click)="editing.set(!editing())">Edit</button>
```

[Full documentation →](./view-transition/README.md)

---

### Media

**Import:** `@telperion/ng-pack/media`

Media devices, camera/microphone tracks, screen captures, the stream that plays them and the audio level of a track as signals. Listeners and tracks are released with the injection context, and a track is replaced when its constraints change.

#### Quick Start

```typescript
readonly devices = mediaDevicesSignal();
readonly camera = userMediaTrackSignal(computed(() => ({ video: { deviceId: { exact: this.cameraId() } } })));
readonly stream = mediaStreamSignal(this.camera); // <video [srcObject]="stream()">
readonly screen = displayMediaTracksSignal(this.screenRequests); // screen.video(), screen.audio(), screen.error()
readonly level = audioLevelSignal(this.microphone); // 0–1, RMS every 100 ms
```

[Full documentation →](./media/README.md)

---

### Iframe Auto Size

**Import:** `@telperion/ng-pack/iframe-auto-size`

Size an `<iframe>` to the content of the framed page: `tngIframeAutoSize` on the frame, `tngIframeAutoSizeClient` on the element to measure in the framed page.

#### Quick Start

```html
<!-- parent page -->
<iframe src="https://auth.example.com/login" tngIframeAutoSize="auth"></iframe>

<!-- framed page -->
<section tngIframeAutoSizeClient="auth">…</section>
```

[Full documentation →](./iframe-auto-size/README.md)

---

### Forms

**Import:** `@telperion/ng-pack/forms`

Helpers that keep template-driven form logic in the template.

#### Key Features

- ✅ `(tngValidSubmit)` — emits `NgForm.value` only on a valid submit, so templates stop repeating `form.valid && …`
- 👆 Submits mark every control as touched (fields show their errors); an invalid one focuses the first invalid control
- 🚫 `[tngRejectValue]` — refuses given values, e.g. a key the server says is taken; the error goes once the value is edited
- 📏 `[tngValidators]` — a list of `ValidatorFn`s on an `ngModel`, `ngModelGroup` or `<form>`
- 🧹 `[tngResetOn]` — resets the form whenever an `Observable` emits (e.g. an action's successes); `tngResetTo="model"` resets to the `[ngModel]` values instead of `null`
- ☑️ `tngCheckList` + `tngCheckOption` — checkboxes as one control whose value is the list of checked values (`required` = at least one)
- 🔽 `SelectValueAccessorDirective` — `<tp-select>` and `<tp-fan>` (`@telperion/elements`) with `ngModel` / `formControl`: a string or `string[]` (any value with `<tp-option [ngValue]>`, `SelectOptionDirective`), dirty only on the user's picks; a `<tp-fan>`'s model follows the option it falls back to
- 🎚️ `RangeValueAccessorDirective` — `<tp-range>` (`@telperion/elements/range`) with `ngModel` / `formControl`: a number, reported on each move of the user
- 📋 `tngModelArray` + `tngModelItem` — rows of controls as an ordered array, with rows added and removed in the template
- 🧩 `provideParentForm()` — a component's `ngModel`s join the form (or `ngModelGroup`) around it, for reusable groups of fields
- 🌊 Built on `outputFromObservable`: the output is a stream derived from `NgForm.ngSubmit`

#### Quick Start

```typescript
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ValidSubmitDirective } from '@telperion/ng-pack/forms';
import { Subject } from 'rxjs';

@Component({
  imports: [FormsModule, ValidSubmitDirective],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <input type="email" name="email" ngModel required email />
      <input type="password" name="password" ngModel required />
      <button type="submit">Sign in</button>
    </form>
  `
})
export class LoginComponent {
  protected readonly submits = new Subject<{ email: string; password: string }>();
}
```

[Full documentation →](./forms/README.md)

---

### Template Signal Forms

**Import:** `@telperion/ng-pack/template-signal-forms`

🚧 **Under Construction**

Signal-based forms utilities for Angular template-driven forms.

---

### Utils

**Import:** `@telperion/ng-pack/utils`

Angular utility functions and plugins for enhanced development experience.

#### Key Features

- 🎯 Event modifier syntax for templates (`.pd`, `.sp`)
- 🔗 Directive-as-service provider utility
- 🌐 Promise-based HTTP client with tuple error handling
- 💬 `describeHttpError` (and its pipe) — a user-facing message from a failed request: by the body's error `code`, by status, or from NestJS `{ message }` bodies; app-wide defaults with `provideHttpErrorMessages`
- 🏷️ `describeErrorCode` — the same wording by `code` for a refusal that came in a successful answer
- � Unified `toSignal` — convert values, Promises, or Observables to Signals
- �📦 Tree-shakeable and type-safe
- ⚡ Zero dependencies

#### Quick Start

**Event Modifiers Plugin**

```typescript
import { provideEventModifiersPlugin } from '@telperion/ng-pack/utils';

bootstrapApplication(AppComponent, {
  providers: [provideEventModifiersPlugin()]
});
```

```html
<!-- Prevent default and stop propagation with modifiers -->
<form (submit.pd)="onSubmit()">...</form>
<div (click.sp)="handleClick()">...</div>
<button (click.pd.sp)="handleButtonClick()">Click me</button>
```

**Construct Fetcher**

```typescript
import { Component } from '@angular/core';
import { constructFetcher } from '@telperion/ng-pack/utils';

@Component({
  selector: 'app-example',
  template: `<button (click)="fetchData()">Fetch Data</button>`
})
export class ExampleComponent {
  private fetcher = constructFetcher();

  async fetchData() {
    const [error, response] = await this.fetcher.get<Data>('/api/data');
    
    if (error) {
      console.error('Error:', error);
      return;
    }
    
    console.log('Data:', response); // narrowed to Data
  }
}
```

Retry failed requests with js-utils `retry` options, still resolving with the tuple (the last error once retries are used up):

```typescript
const [error, session] = await this.fetcher
  .withRetry({ count: 3, delay: attempt => seconds(2 ** attempt), when: error => error instanceof HttpErrorResponse && error.status === 0 })
  .post<Session>('/auth/refresh', null, { withCredentials: true });
```

**Provide Service Directive**

```typescript
import { provideServiceDirective } from '@telperion/ng-pack/utils';

// Create an injection token
export const ParentService = new InjectionToken<ParentDirective>("ParentService");

// Provide directive as service
@Directive({
  selector: '[parent]',
  providers: [provideServiceDirective(ParentService, ParentDirective)],
})
export class ParentDirective { }

// Inject in child
@Directive({ selector: '[child]' })
export class ChildDirective {
  private parent = inject(ParentService);
}
```

[Full documentation →](./utils/README.md)

---

## Development

### Running Unit Tests

Run `pnpm nx test ng-pack` to execute the unit tests. It runs both suites:

- `pnpm nx run ng-pack:test/unit` — plain specs (`*.spec.ts`) in Node, without the Angular compiler
- `pnpm nx run ng-pack:test/testbed` — specs that render templates through TestBed (`*.testbed.spec.ts`), in jsdom

### Building

Run `pnpm nx build ng-pack` to build the library.

### Supported Angular versions

The package is built with the workspace's Angular version, the lowest one it supports: an app can use a library built with its own Angular version or an older one, not a newer one. `peerDependencies` in `package.json` lists every supported major. The same packages are in `devDependencies` as `*` (the workspace's version), because the release build installs this `package.json` on its own and would otherwise take the newest supported Angular.

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
