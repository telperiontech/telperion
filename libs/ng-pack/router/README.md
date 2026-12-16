# @telperion/ng-pack/router

Parameters of the current route as Angular signals, and view transition types by route.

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

## `routeTransitionTypes`

Options for the router's `withViewTransitions` that give each navigation [view transition types](https://developer.mozilla.org/docs/Web/API/ViewTransition/types) by the routes it goes between, so the styles can animate each way differently with `:active-view-transition-type(…)`.

```typescript
import { inject } from '@angular/core';
import { provideRouter, withViewTransitions } from '@angular/router';
import { routeTransitionTypes } from '@telperion/ng-pack/router';

provideRouter(
  routes,
  withViewTransitions(
    routeTransitionTypes(
      {
        '>settings': () => ['open'],
        'settings>': () => ['close'],
        // Runs in an injection context: which way the next page lies comes from a service
        '>': ({ from, to }) => [inject(Pages).direction(from, to)],
      },
      { skipInitialTransition: true },
    ),
  ),
);
```

```css
:active-view-transition-type(open)::view-transition-new(root) {
  animation: slide-up 250ms ease both;
}
```

`byRoute` is keyed by `from>to`, the route patterns before and after the navigation: the `path`s of the activated routes from the root down the primary outlet, joined with `/`. The empty path is `''`, so `'>settings'` goes from the home route to `settings`, and a child route reads `'meetings/:id'`. The value is a function of the router's `ViewTransitionInfo` (`transition`, `from`, `to`) that returns the types; a navigation whose key is missing gets none (and with no default animation in the styles, no animation). A navigation that stays on one route (`'>'`, only the query changed) has a key of its own.

`routeTransitionTypes(byRoute: Record<string, (info: ViewTransitionInfo) => readonly string[]>, options?: Omit<ViewTransitionsFeatureOptions, 'onViewTransitionCreated'>): ViewTransitionsFeatureOptions`

The second argument is passed on (`skipInitialTransition`). Browsers without types (Chrome before 125) run the transition untyped. For view transitions around a signal write instead of a navigation, see [`viewTransitionSignal`](../view-transition/README.md).

## Notes

- Both read the `ActivatedRoute` of the injection context: call them in a routed component (or a service it provides), not in a root service, which only sees the root route.
- Outside an injection context, pass an `injector` that can give the `ActivatedRoute`, e.g. a routed component's.
- The signals have a value from the start (`ActivatedRoute`'s maps replay theirs) and change only when the parameter does.
- `@angular/router` is an optional peer dependency of `@telperion/ng-pack`; this entry point needs it.
