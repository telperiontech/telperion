# @telperion/ng-pack

[![npm version](https://img.shields.io/npm/v/@telperion/ng-pack.svg)](https://www.npmjs.com/package/@telperion/ng-pack)
[![npm downloads](https://img.shields.io/npm/dm/@telperion/ng-pack.svg)](https://www.npmjs.com/package/@telperion/ng-pack)
[![License](https://img.shields.io/npm/l/@telperion/ng-pack.svg)](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE)

A collection of Angular utilities and libraries

## Installation

```bash
npm install @telperion/ng-pack
```

## Available Modules

### Common

**Import:** `@telperion/ng-pack/common`

Common Angular pipes and directives for key-value data structures (`Map`, `Set`, plain objects), template iteration, and element observation.

#### Key Features

- 🔑 `keys` pipe — extract keys from any key-value structure
- 📦 `values` pipe — extract values from any key-value structure
- 📋 `entries` pipe — extract entries as `{ key, value }` objects
- 🔁 `times` pipe — generate `[0, 1, ..., n-1]` array for repeating template blocks
- 📐 `tngObserveSize` directive — observe element size via `ResizeObserver` with signal-based API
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

Angular service for Server-Sent Events (SSE) with RxJS Observables and HttpClient-inspired interceptors.

#### Key Features

- 🚀 Observable-based API integrated with RxJS ecosystem
- 🔗 HttpClient-inspired interceptor chain for request manipulation
- 🎯 Type-safe with full generic support
- ⚡ EventSource wrapper with automatic cleanup
- 🔄 Real-time streaming data updates
- 🎨 Feature-based configuration

#### Quick Start

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideSseClient, withSseInterceptors, withBaseInit } from '@telperion/ng-pack/sse-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideSseClient(
      withBaseInit({ withCredentials: true }),
      withSseInterceptors(loggingInterceptor, authInterceptor)
    ),
  ]
};
```

```typescript
import { Component, inject } from '@angular/core';
import { SseClient } from '@telperion/ng-pack/sse-client';
import { AsyncPipe } from '@angular/common';

interface StockUpdate {
  symbol: string;
  price: number;
  change: number;
}

@Component({
  selector: 'app-stock-ticker',
  template: `
    <div>
      <h2>Live Stock Prices</h2>
      @if (stockUpdates$ | async; as update) {
        <div class="stock-card">
          <span>{{ update.symbol }}: \${{ update.price }}</span>
          <span [class.positive]="update.change > 0">
            {{ update.change > 0 ? '+' : '' }}{{ update.change }}%
          </span>
        </div>
      }
    </div>
  `,
  standalone: true,
  imports: [AsyncPipe]
})
export class StockTickerComponent {
  private sseClient = inject(SseClient);

  // Start SSE connection and get Observable stream
  stockUpdates$ = this.sseClient.start<StockUpdate>('/api/stocks/stream');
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

### Forms

**Import:** `@telperion/ng-pack/forms`

Helpers that keep template-driven form logic in the template.

#### Key Features

- ✅ `(tngValidSubmit)` — emits `NgForm.value` only on a valid submit, so templates stop repeating `form.valid && …`
- 👆 Invalid submits mark every control as touched (fields show their errors) and focus the first invalid control
- 🧾 `[tngValidSubmitShape]` — types the emitted value (no `any`) and checks it at runtime against the registered controls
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
    <form (tngValidSubmit)="submits.next($event)" [tngValidSubmitShape]="{ email: 'string', password: 'string' }">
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

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
