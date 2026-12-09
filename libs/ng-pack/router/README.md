# @telperion/ng-pack/router

Parameters of the current route as Angular signals.

## Motivation

`route.snapshot.paramMap.get('id')` reads the parameter once. When the router reuses the component for another URL (`/meetings/1` → `/meetings/2`), the snapshot keeps the first value; following it takes `paramMap`, `map`, `toSignal` and a default for a missing parameter in every component. These signals do it in one call.

## `routeParam`

A path parameter (`:id` of `meetings/:id`) of the route of the injection context, as a `Signal<string>`: `''` while the route has none.

```typescript
import { Component } from '@angular/core';
import { routeParam } from '@telperion/ng-pack/router';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

@Component({ /* … */ })
export class MeetingPage {
  readonly #id = routeParam('id');
  readonly meeting = fetcherSignal(() => `@@api/meetings/${this.#id()}`);
}
```

`routeParam(name: string, options?: { injector?: Injector }): Signal<string>`

## `queryParam`

A query parameter (`tab` of `?tab=members`) as a `Signal<string>`: `''` while the URL has none; a parameter given more than once reads as its first value.

```typescript
import { computed } from '@angular/core';
import { queryParam } from '@telperion/ng-pack/router';

export class SettingsPage {
  readonly tab = queryParam('tab');
  readonly activeTab = computed(() => this.tab() || 'general');
}
```

`queryParam(name: string, options?: { injector?: Injector }): Signal<string>`

## Notes

- Both read the `ActivatedRoute` of the injection context: call them in a routed component (or a service it provides), not in a root service, which only sees the root route.
- Outside an injection context, pass an `injector` that can give the `ActivatedRoute`, e.g. a routed component's.
- The signals have a value from the start (`ActivatedRoute`'s maps replay theirs) and change only when the parameter does.
- `@angular/router` is an optional peer dependency of `@telperion/ng-pack`; this entry point needs it.
