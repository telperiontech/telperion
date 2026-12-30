## A request as a signal

`fetcherSignal()` sends a request with Angular's `HttpClient` and gives its response as a signal. `fallback` is the value until the first response. `loading()` and `error()` say where the request stands.

```ts
import { Component } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

@Component({
  selector: 'app-users',
  template: `
    @if (users.loading()) {
      <p>Loading…</p>
    } @else if (users.error()) {
      <p>Failed to load users.</p>
    }
    @for (user of users(); track user.id) {
      <li>{{ user.name }}</li>
    }
  `,
})
export class Users {
  readonly users = fetcherSignal<User[]>({ url: '/api/users', fallback: [] });
}
```

It needs `provideHttpClient()`, and an injection context: a field initializer, or an `injector` option.

## Options from signals

Any option may be a plain value, a `Signal`, an `Observable` or a `Promise`. When one changes, the request is sent again; changes that come together send one request.

```ts
readonly teamId = input.required<string>();
readonly query = signal('');

readonly members = fetcherSignal<Member[]>({
  url: '/api/teams/:team/members',
  params: computed(() => ({ team: this.teamId() })),
  queryParams: computed(() => ({ q: this.query() })),
  fallback: [],
});
```

`:name` placeholders in `url` are filled from `params`, URL-encoded. `queryParams` takes a plain object or `HttpParams`.

<!-- demo: fetch -->

A Service Worker plays the API in this demo. Typing in the search sends one request per pause; its log shows each request the list made. Adding a book is an [`actionSignal`](./actions) run with `reloads: [this.books]`: the button stays busy until the list has the new book. Add a title twice to see the server's error as `message()`.

## What stays on screen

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

## When to load again

- `skip: true` (a value or a signal) sends nothing while it holds, e.g. while there are no ids to ask for.
- `reload()` sends the current request again, and returns a `Promise` of its new value.
- `reloadOn` does the same on every emission of an `Observable`: a timer, or a server-sent event that says the data changed.

```ts
readonly status = fetcherSignal<Status[]>({ url: '/api/status', fallback: [], reloadOn: interval(15_000) });
```

For requests a user starts (POST, PATCH, DELETE), use [`actionSignal`](./actions): it reloads the fetchers that show the changed data.

## Paged lists

`PagedQuery` keeps the search, the filters and the page of a list as one query for `queryParams`: see [Paged lists](./paged-lists).
