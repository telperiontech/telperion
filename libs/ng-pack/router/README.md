# @telperion/ng-pack/router

Parameters of the current route as Angular signals, and a router history kept in memory instead of the address bar.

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

## `provideMemoryLocation`

Keeps the router's history in memory: navigation never reads or changes the address bar. For pages whose URL is not the app's to change, such as a browser extension's new tab or popup, an embedded widget, or a dialog with routes of its own.

```typescript
import { provideRouter } from '@angular/router';
import { provideMemoryLocation } from '@telperion/ng-pack/router';

bootstrapApplication(App, {
  providers: [provideRouter(routes), provideMemoryLocation({ url: '/' })],
});
```

`provideMemoryLocation(options?: { url?: string }): EnvironmentProviders`

- **The app's own history.** `routerLink`, `router.navigate()`, guards, `Location.back()` and `Location.forward()` work as usual; they move through the app's history, not the browser's.
- **Starting point.** The app starts at `url` (`'/'` by default) on every load: nothing of the history survives a reload. Keep what must survive (the open page, a tab) in storage, e.g. with `@telperion/ng-pack/storage-signals`, and navigate to it on start.
- **Browser semantics.** A push drops the entries after the current one and a replace keeps them. Only moving through the history sends events: a `popstate`, and a `hashchange` when the hash changed. The browser's own Back button does not move the app's history.
- **`MemoryPlatformLocation`** is the `PlatformLocation` behind it, exported for `{ provide: PlatformLocation, useClass: MemoryPlatformLocation }` (it starts at `'/'`) or for use in tests.

Angular's `MockPlatformLocation` (`@angular/common/testing`) works in a similar way, but it is a testing utility: it also simulates a host, and it is not meant for production code.

## Notes

- `routeParam` and `queryParam` read the `ActivatedRoute` of the injection context: call them in a routed component (or a service it provides), not in a root service, which only sees the root route.
- Outside an injection context, pass an `injector` that can give the `ActivatedRoute`, e.g. a routed component's.
- The signals have a value from the start (`ActivatedRoute`'s maps replay theirs) and change only when the parameter does.
- `@angular/router` is an optional peer dependency of `@telperion/ng-pack`; this entry point needs it.
