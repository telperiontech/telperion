# @telperion/ng-pack/router

Parameters and the pattern of the current route as Angular signals, a dialog kept in the address, navigation by a stream, view transition types by route, a router history kept in memory instead of the address bar, a router that stays below a base path, and plain links that navigate in the app.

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

`set` writes the parameter into the URL and leaves the other parameters and the fragment alone; `null` or `''` takes it out:

```html
<button (click)="tab.set('members')">Members</button>
<input type="search" [value]="search()" (input)="search.set($any($event.target).value, { replaceUrl: true })" />
```

It is a navigation: it adds a history entry unless `replaceUrl` is set, the signal changes when the router is done, and the promise says whether it navigated. A navigation started before the last one ended replaces it, so change several parameters at once with `router.navigate`.

`queryParam(name: string, options?: { injector?: Injector }): QueryParamSignal`

## `queryDialog`

A [`dialogSignal`](../dialog/README.md) whose target is a query parameter (`?item=42`). The open dialog has an address: it can be linked to, survives a reload, and Back closes it.

```typescript
import { DialogDirective } from '@telperion/ng-pack/dialog';
import { queryDialog } from '@telperion/ng-pack/router';

@Component({
  imports: [DialogDirective, ItemDetails],
  template: `
    <button (click)="item.open('42')">Open</button>

    <dialog [tngDialog]="item">
      @if (item.shown(); as id) { <app-item-details [id]="id" /> }
    </dialog>
  `,
})
export class ItemsPage {
  readonly item = queryDialog('item');
}
```

- **Opening** navigates, so the dialog shows when the router is done. A `routerLink` with the parameter opens it too. Another target while it is open replaces the address.
- **Closing** takes back the history entry that `open` added, so Back does not open the dialog again. When the page was opened with the dialog's address, or through a link, it only takes the parameter out.
- **Until the router is done with a close** the dialog stays as it is, also after `Esc`: a question whether to leave opens above it, and a route that refuses, because something typed is not saved, changes nothing. An element that closed by itself, e.g. by a `form[method=dialog]`, is shown again then. A guard only runs for a change of the query with `runGuardsAndResolvers: 'always'` or `'paramsOrQueryParamsChange'` on its route. Add `withRouterConfig({ canceledNavigationResolution: 'computed' })`, or a refused Back leaves the history one step off, as for every refused Back in Angular.
- **`action`** is that of `dialogSignal`: every opening resets it, also one by a link, and its success closes the dialog.
- **The target is text from the address:** never empty, and anyone can write it. Look the item up by it, and show something when there is none. A dialog about nothing in particular takes any text: `create.open('yes')`.

`queryDialog(name: string, options?: { action?: DialogAction; injector?: Injector }): DialogSignal<string>`

## `navigateOn`

Navigates to each target of a stream, e.g. to the new project once it is created.

```typescript
import { navigateOn } from '@telperion/ng-pack/router';

export class NewProjectPage {
  readonly create = actionSignal({ request: (name: string, { http }) => http.post<Project>('/api/projects', { name }) });
  readonly leaving = navigateOn(this.create.succeeded.pipe(map(({ id }) => ['..', id])));
}
```

```html
<button [disabled]="create.pending() || leaving()">Create</button>
```

- **A target** is an address (`'/members?tab=new'`, `'../members'`), the commands of a `routerLink` (`['..', id]`), a `UrlTree`, or `{ to, ...options }` with one of them and the router's options (`replaceUrl`, `state`; `queryParams` with commands). What does not start with `/` is resolved from the route of the component.
- **The signal** is `true` while a navigation runs.
- **It stops with the component**, and the latest target wins. A navigation that fails goes to the `ErrorHandler`, and the next target is still followed.

`navigateOn(targets: Observable<NavigationTarget>, options?: { injector?: Injector }): Signal<boolean>`

## `routePattern`

The pattern of the active route (`/meetings/:id`) as a `Signal<string>`: the `path`s of the primary routes from the root down to the leaf, joined; `'/'` before the first navigation and for the empty route. It names the page without what the URL carries (parameter values, query, fragment), so use it where the page is reported somewhere: an analytics page view, a log entry, an error report.

```typescript
import { routePattern } from '@telperion/ng-pack/router';

export class App {
  readonly page = routePattern(); // '/meetings/:id' on /meetings/42?tab=notes
}
```

`routePattern(options?: { injector?: Injector }): Signal<string>`

It changes once per completed navigation, so two navigations to one pattern (`/meetings/1` → `/meetings/2`) read as one value. To count navigations, map the router's `NavigationEnd` events with `routePatternOf(router.routerState.snapshot.root)`.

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

## `provideBasePathRouting`

Runs the router below a base path and keeps it away from every other URL. For a page that holds more than one router: an Angular app nested in another app, or in a site that changes pages without a reload.

```typescript
import { provideRouter } from '@angular/router';
import { provideBasePathRouting } from '@telperion/ng-pack/router';

bootstrapApplication(Calendar, {
  providers: [provideRouter(routes), provideBasePathRouting('/app/calendar')],
});
```

`provideBasePathRouting(basePath: string): EnvironmentProviders`

- **Why not only `APP_BASE_HREF`.** It puts the base path in front of the app's URLs, but the router still hears every `popstate`. When Back leaves the app (`/app/calendar` → `/app`) while it is still on the page, it takes `/app` for a page of its own, shows its not-found route and writes `/app/calendar/app` into the address bar. With this, it skips the navigation and leaves the URL alone.
- **Whole segments.** `/app/calendar` and `/app/calendar/42` belong to the app, `/app/calendars` does not. `'/'` leaves every URL to it.
- **Any `PlatformLocation`.** It reads the URL through Angular, so it also works with `provideMemoryLocation` (start it at a `url` below the base path).
- It provides `APP_BASE_HREF` and Angular's `UrlHandlingStrategy`. [`createNgMfe`](../mfe/README.md) includes it.

## `[tngPlainLinks]`

Plain links (`<a href="/projects/7">`) inside the element navigate with the router instead of loading the app again. For content that is not a template of the app, such as HTML from a server or an editor.

```html
<article tngPlainLinks [innerHTML]="html()"></article>
```

- **Left to the browser:** links to another origin or outside the app's base path, with a `target` or `download`, clicks that open a tab or a window, and clicks somebody has handled already, such as `routerLink`. `target="_self"` asks for a full page load.
- **Files look like pages.** When the content links to files of the app's origin, say which addresses are pages: `[tngPlainLinks]="isPage"` with `isPage = (url: URL) => !url.pathname.startsWith('/files/')`.
- Links in open shadow roots count too.

`appPath()` is the part that knows the app: in an injection context it returns a function that gives a `URL` as the router takes it, without the base path, or `null` when it is outside the app.

## Notes

- `routeParam` and `queryParam` read the `ActivatedRoute` of the injection context: call them in a routed component (or a service it provides), not in a root service, which only sees the root route.
- Outside an injection context, pass an `injector` that can give the `ActivatedRoute`, e.g. a routed component's.
- The signals have a value from the start (`ActivatedRoute`'s maps replay theirs) and change only when the parameter does.
- `@angular/router` is an optional peer dependency of `@telperion/ng-pack`; this entry point needs it.
