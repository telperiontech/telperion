## A request as a signal

`fetcherSignal()` sends a request with Angular's `HttpClient` and gives its response as a signal. `fallback` is the value until the first response, and the value after a failed one. `loading()` and `error()` say where the request stands.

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

## When to load again

- `skip: true` (a value or a signal) sends nothing while it holds, e.g. while there are no ids to ask for.
- `reload()` sends the current request again, and returns a `Promise` of its new value.
- `reloadOn` does the same on every emission of an `Observable`: a timer, or a server-sent event that says the data changed.

```ts
readonly status = fetcherSignal<Status[]>({ url: '/api/status', fallback: [], reloadOn: interval(15_000) });
```

For requests a user starts (POST, PATCH, DELETE), use [`actionSignal`](./actions): it reloads the fetchers that show the changed data.

## Paged lists

For a list endpoint of [`@telperion/nest-pack/pagination`](/nest-pack/guides/dtos#the-page-query) (`?page&pageSize&search` → `{ items, total, page, pageSize }`), `PagedQuery` of [`@telperion/ng-pack/pagination`](../pagination/paged-query) keeps the search, the filters and the page: the search is trimmed and debounced, the form's other values (a status select, a checkbox) are the filters, sent at once with the empty ones left out, and a new search or a changed filter starts over at page 1. Name the filters in the type argument: `new PagedQuery<{ status: Status | null }>()`.

```ts
protected readonly query = new PagedQuery();

protected readonly members = fetcherSignal<Page<Member> | null>({
  url: '/api/members',
  queryParams: this.query.queryParams,
  fallback: null,
});
```

```html
<form role="search" (tngValueChange)="query.searches.next($event)">
  <tui-field label="Search"><input type="search" name="search" ngModel></tui-field>
</form>
<tui-pager [query]="query" [page]="members()" />
```

`tui-pager` comes from `@telperion/ng-ui/pager`; any pager that sets `query.page` works the same.
