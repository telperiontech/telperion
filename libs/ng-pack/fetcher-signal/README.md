# @telperion/ng-pack/fetcher-signal

Reactive, signal-based HTTP fetcher for Angular built on top of `HttpClient` and Angular signals.

## Features

- 🚦 **Signal-first API** — the result is a `Signal<T>` you can read directly in templates
- 🔁 **Reactive options** — pass `Signal`, `Observable`, `Promise`, or plain values for any option; the request re-runs automatically when they change
- 🛣️ **Path parameters** — declarative `:name` placeholders filled from the `params` option (URL-encoded)
- 🔍 **Query parameters** — accept a plain object or `HttpParams`
- ⚠️ **Built-in `error` and `loading` signals** — first-class request state, no manual bookkeeping
- 🧯 **Fallback value** — shown while there is no answer to show
- 📌 **`keep` option** — whether the last answer stays on screen while the next request loads and when it fails
- ⏭️ **`skip` option** — no request (nor reload) while it is `true`, e.g. when there are no ids to ask for
- 🔄 **Manual `reload()`** — re-trigger the current request without changing options; returns a `Promise` that resolves once the new response is in
- 📡 **`reloadOn` option** — the declarative `reload()`: every emission of an `Observable` (server-sent events, a timer) re-runs the request
- ⏳ **`loaded` promise** — `await` the next successful answer or failure without subscribing to signals
- 🧩 **Works inside or outside an injection context** — pass an `Injector` when needed
- 🎯 **Fully typed generics** — `Result`, `Body`, `Params`, and `QueryParams`

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/fetcher-signal`.

```bash
npm install @telperion/ng-pack
```

## Setup

`fetcherSignal()` uses Angular's `HttpClient` under the hood, so make sure `provideHttpClient()` is registered in your application config:

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(),
    // ... other providers
  ]
};
```

## Usage

### Quick Start

Read a remote resource as a signal:

```typescript
import { Component } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

interface User {
  id: number;
  name: string;
}

@Component({
  selector: 'app-users',
  standalone: true,
  template: `
    @if (users.loading()) {
      <p>Loading…</p>
    } @else if (users.error()) {
      <p>Failed to load users.</p>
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
  users = fetcherSignal<User[]>({
    url: '/api/users',
    fallback: []
  });
}
```

### Reactive Options

Any option can be a `Signal`, `Observable`, or `Promise`. When its value changes, the request automatically re-runs (debounced by 10ms so multiple option changes batch into a single fetch).

```typescript
import { Component, computed, signal } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

@Component({
  selector: 'app-search',
  standalone: true,
  template: `
    <input [value]="query()" (input)="query.set($any($event.target).value)" />

    @if (results.loading()) { <p>Searching…</p> }

    <ul>
      @for (item of results(); track item.id) {
        <li>{{ item.title }}</li>
      }
    </ul>
  `
})
export class SearchComponent {
  query = signal('');

  results = fetcherSignal<{ id: number; title: string }[]>({
    url: '/api/search',
    queryParams: computed(() => ({ q: this.query() })),
    fallback: []
  });
}
```

### Path Parameters

Use `:name` placeholders in the URL and provide their values via the `params` option. Values are URL-encoded automatically; missing keys throw.

```typescript
import { Component, input } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

interface User { id: number; name: string; email: string; }

@Component({
  selector: 'app-user-detail',
  standalone: true,
  template: `
    @if (user(); as u) {
      <h2>{{ u.name }}</h2>
      <p>{{ u.email }}</p>
    }
  `
})
export class UserDetailComponent {
  userId = input.required<string>();

  user = fetcherSignal<User>({
    url: '/api/users/:id',
    params: computed(() => ({ id: this.userId() }))
  });
}
```

### Query Parameters

`queryParams` accepts a plain `Record<string, string>` or an `HttpParams` instance:

```typescript
import { HttpParams } from '@angular/common/http';

const list = fetcherSignal<Item[]>({
  url: '/api/items',
  queryParams: new HttpParams().set('page', '1').set('size', '20'),
  fallback: []
});
```

### POST / PUT / DELETE

Set `method` and `body`. Both can be reactive:

```typescript
import { Component, signal } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

@Component({
  selector: 'app-create-user',
  standalone: true,
  template: `
    <button (click)="payload.set({ name: 'Alice' })">Create user</button>

    @if (created(); as user) {
      <p>Created user #{{ user.id }}</p>
    }
  `
})
export class CreateUserComponent {
  payload = signal<{ name: string } | null>(null);

  created = fetcherSignal<{ id: number; name: string }, { name: string } | null>({
    url: '/api/users',
    method: 'post',
    body: this.payload
  });
}
```

### Error Handling and Fallback

`fallback` is the value while there is no answer to show: before the first one, and when [`keep`](#what-stays-on-screen) drops one. The `error` signal exposes the underlying error and is reset to `null` on each successful response.

```typescript
const profile = fetcherSignal<Profile>({
  url: '/api/profile',
  fallback: { id: 0, name: 'Guest' } as Profile
});

effect(() => {
  if (profile.error()) {
    console.error('Profile fetch failed:', profile.error());
  }
});
```

### What Stays on Screen

`keep` says whether the last answer stays when a request starts and when it fails:

| `keep` | A reload fails | The request changed, no answer yet | The changed request fails | For |
| --- | --- | --- | --- | --- |
| `'until-answered'` (default) | stays | stays | `fallback` | lists, pages, searches |
| `'same-request'` | stays | `fallback` | `fallback` | the page of one item |
| `'until-error'` | `fallback` | stays | `fallback` | data that must not outlive an error |

```ts
readonly item = fetcherSignal<Item | null>({
  url: '/api/items/:id',
  params: computed(() => ({ id: this.id() })),
  fallback: null,
  keep: 'same-request', // item 1 never shows under the address of item 2
});
```

`provideFetcherSignal({ keep })` sets the rule of the whole app or a route. By default data also stays after a reload that answered 401, so an app with a sign-in says once which failures empty its pages. What a status means is up to the app:

```ts
provideFetcherSignal({ keep: untilAnswered({ except: [401, 403, 404] }) })
```

The `keep` of a fetcher **replaces** that rule, with its exceptions. To add to it, build on `inherited()`:

| `keep` of a page | What it does |
| --- | --- |
| *(none)* | the app's rule |
| `everyOf(inherited(), 'same-request')` | the app's rule, and another item empties the page too. For the page of one item |
| `inherited({ except: [410] })` | the app's rule, and a 410 empties the page too |
| `sameRequest({ except: [403, 404] })` | its own rule instead, e.g. to keep a page after a 401 while someone types |

- `untilAnswered()`, `sameRequest()` and `untilError()` are the names as functions. The first two and `inherited()` take `except`: HTTP statuses, or a function of the error.
- `inherited()` is the rule of the nearest `provideFetcherSignal` above, so a route can build on the app's.
- `everyOf()` keeps a value while all its rules do. It takes names and functions.

A function of your own decides for itself. It gets a step: the `value` on screen, what `changed` since the request that value answered (`url`, `method`, `headers`, `body`, `queryParams`, `params`, compared by content; empty for a reload) and the `error` (`null` while a request starts). Its second argument is the inherited rule:

```ts
// The app's rule, but a draft is never dropped
keep: (step, inherited) => inherited(step) || step.value.isDraft
```

`stale()` is `true` while the value shown is the answer to an earlier request, whether the latest one is still in flight or failed, e.g. to dim it.

### Manual Reload

Call `reload()` to re-run the current request without changing any option. It returns a `Promise<void>` that resolves when the request has an answer or failed — equivalent to awaiting [`loaded`](#awaiting-the-next-response) right after triggering the reload.

```typescript
@Component({
  selector: 'app-stats',
  standalone: true,
  template: `
    <button (click)="refresh()" [disabled]="stats.loading()">
      Refresh
    </button>

    <pre>{{ stats() | json }}</pre>
  `
})
export class StatsComponent {
  stats = fetcherSignal<Stats>({
    url: '/api/stats',
    fallback: {} as Stats
  });

  async refresh() {
    await this.stats.reload();
    console.log('latest stats:', this.stats());
  }
}
```

### Reload on Events

When something outside the request decides that the data is stale (a server-sent event saying
"this changed", a timer, another form's submit), pass it as `reloadOn`. Every emission re-runs the
current request, exactly like `reload()`, without a subscription or a method call in your class.
The emitted values are ignored.

```typescript
import { Component, inject } from '@angular/core';
import { SseClient } from '@telperion/ng-pack/sse-client';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { debounceTime, interval } from 'rxjs';

@Component({ /* ... */ })
export class OverviewComponent {
  // re-read the overview whenever the server announces a change
  overview = fetcherSignal<Overview | null>({
    url: '/api/overview',
    fallback: null,
    reloadOn: inject(SseClient).start('/api/events').pipe(debounceTime(300))
  });

  // or poll
  status = fetcherSignal<Status[]>({ url: '/api/status', fallback: [], reloadOn: interval(15_000) });
}
```

`reloadOn` is subscribed while the fetcher has a request to run and is subscribed again when the
other options change, so share a hot source (e.g. with `share()`) when several fetchers listen to
the same stream.

### Awaiting the Next Response

`loaded` is a getter that returns a fresh `Promise<void>` resolving the next time `loading` flips back to `false` — that is, once the request has an answer or failed. It is useful in tests, route resolvers, effects, and anywhere you need to `await` the fetcher without subscribing to the signal.

```typescript
const users = fetcherSignal<User[]>({ url: '/api/users', fallback: [] });

await users.loaded;       // wait for the initial response
console.log(users());     // populated value

// later, after an option changes or reload() is called:
await users.loaded;       // wait for the next response
```

Because `loaded` is a getter, each access returns a new promise that tracks the *next* settle of the request — never a cached one. When the fetcher's injector is destroyed before that, or was already, the promise resolves (it does not reject).

### Skipping the Request

While `skip` is `true` the fetcher sends nothing, and `reload()` / `reloadOn` do nothing: the value is
`fallback`, `loading()` is `false` and `error()` is `null`. Once it turns `false`, the request is sent.

```typescript
readonly ids = input<string[]>([]);

readonly members = fetcherSignal<Member[]>({
  url: '/api/members',
  queryParams: computed(() => ({ ids: this.ids().join(',') })),
  skip: computed(() => this.ids().length === 0),
  fallback: [],
});
```

### Use Outside an Injection Context

When calling `fetcherSignal()` outside of an injection context (e.g. in a plain class or factory), pass an `Injector` as the second argument:

```typescript
import { Injector } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

export function createUserFetcher(injector: Injector, userId: string) {
  return fetcherSignal<User>(
    {
      url: '/api/users/:id',
      params: { id: userId }
    },
    injector
  );
}
```

## API Reference

### `fetcherSignal<Result, Body, Params, QueryParams>(options, injector?): FetcherSignal<Result>`

Creates a reactive HTTP fetcher exposed as a `Signal`.

**Type parameters:**

| Parameter     | Default | Description                          |
| ------------- | ------- | ------------------------------------ |
| `Result`      | `any`   | Type of the response body            |
| `Body`        | `null`  | Type of the request body             |
| `Params`      | `{}`    | Shape of the URL path parameter map  |
| `QueryParams` | `{}`    | Shape of the query parameter object  |

**Parameters:**

- `options` — see [`FetcherSignalOptions`](#fetchersignaloptions) below
- `injector` *(optional)* — Angular `Injector` to use when called outside an injection context

**Returns:** A [`FetcherSignal<Result>`](#fetchersignalresult).

---

### `FetcherSignalOptions`

Each field accepts a plain value, `Signal`, `Promise`, or `Observable` of that value. Reactive option changes trigger a re-fetch (debounced by 10ms).

| Option        | Type                                                       | Default | Description                                                                   |
| ------------- | ---------------------------------------------------------- | ------- | ----------------------------------------------------------------------------- |
| `url`         | `string`                                                   | `''`    | Endpoint URL. Supports `:name` placeholders filled from `params`.             |
| `method`      | `'get' \| 'post' \| 'put' \| 'delete' \| 'patch' \| ...`   | `'get'` | HTTP method (any string accepted by `HttpClient.request`).                    |
| `headers`     | `Record<string, string>`                                   | `{}`    | Request headers.                                                              |
| `body`        | `Body`                                                     | `null`  | Request body for non-`get` methods.                                           |
| `queryParams` | `Record<string, string> \| HttpParams`                     | `{}`    | Query string parameters.                                                      |
| `params`      | `Record<string, string>`                                   | `{}`    | Values for `:name` placeholders in `url`. Missing keys throw at request time. |
| `fallback`    | `Result`                                                   | `null`  | The value while there is no answer to show.                                   |
| `keep`        | `FetcherKeep<Result>` (a name or a function)               | the app's, else `'until-answered'` | Whether the last answer stays when a request starts and when it fails. See [What Stays on Screen](#what-stays-on-screen). |
| `reloadOn`    | `Observable<unknown>` (only an Observable)                 | –       | Every emission re-runs the current request, like `reload()`.                  |
| `skip`        | `boolean`                                                  | `false` | While `true`, no request is sent or reloaded: the value is `fallback`, `loading` is `false`, `error` is `null`. |

---

### `FetcherSignal<Result>`

A `Signal<Result>` extended with request state and a manual reload trigger.

| Member     | Type                    | Description                                                                                                                       |
| ---------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| *(call)*   | `() => Result`          | Reads the latest result (or `fallback` while there is none to show).                                                                |
| `error`    | `Signal<Error \| null>` | Latest request error; reset to `null` on each successful response.                                                                |
| `loading`  | `Signal<boolean>`       | `true` while a request is in flight, `false` once it has an answer or failed.                                                     |
| `stale`    | `Signal<boolean>`       | The value shown is the answer to an earlier request: the latest one is in flight, or failed. `false` while `fallback` shows.      |
| `reload()` | `() => Promise<void>`   | Re-runs the current request without changing options. The returned promise resolves once the request has an answer or failed (see `loaded`). |
| `loaded`   | `Promise<void>` *(getter)* | A fresh promise that resolves the next time `loading` flips back to `false` (after an answer or a failure). |

## Notes

- **Debounced option changes** — option updates are batched with a 10ms `debounceTime`. Multiple synchronous signal updates produce a single request.
- **A failed request** — sets `error`; [`keep`](#what-stays-on-screen) decides whether the last answer stays or `fallback` shows.
- **Path parameter encoding** — values are passed through `encodeURIComponent`. Missing keys throw `Missing parameter '<key>' for URL '<url>'`.

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
