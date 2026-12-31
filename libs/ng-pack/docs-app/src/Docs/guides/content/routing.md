## Parameters as signals

`route.snapshot.paramMap` reads a parameter once. When the router keeps the component for the next URL (`/meetings/1` → `/meetings/2`), the snapshot still says `1`. `routeParam()` and `queryParam()` from `@telperion/ng-pack/router` follow the route instead.

```ts
import { Component, computed } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { queryParam, routeParam } from '@telperion/ng-pack/router';

@Component({
  selector: 'app-meeting',
  template: `<h1>{{ meeting()?.title }}</h1>`,
})
export class MeetingPage {
  // /meetings/:id?tab=notes
  readonly id = routeParam('id');
  readonly tab = queryParam('tab');
  readonly activeTab = computed(() => this.tab() || 'agenda');

  readonly meeting = fetcherSignal<Meeting | null>({
    url: '/api/meetings/:id',
    params: computed(() => ({ id: this.id() })),
    fallback: null,
  });
}
```

Both are `Signal<string>`, and `''` while the parameter is missing. They read the route of the component that calls them, so call them in a routed component or a service it provides. A root service sees only the root route.

`set` of a query parameter writes the parameter into the URL and leaves the other parameters and the fragment alone; `null` or `''` takes it out:

```html
<button (click)="tab.set('members')">Members</button>
<input type="search" [value]="search()" (input)="search.set($any($event.target).value, { replaceUrl: true })" />
```

It is a navigation: it adds a history entry unless `replaceUrl` is set, the signal changes when the router is done, and the promise says whether it navigated. A navigation started before the last one ended replaces it, so change several parameters at once with `router.navigate`.

## A dialog with an address

A [`dialogSignal`](./dialogs) whose target is a query parameter (`?item=42`). The open dialog has an address: it can be linked to, survives a reload, and Back closes it.

```ts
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

## Going on after a success

`navigateOn()` navigates to each target of a stream, e.g. to the new project once it is created.

```ts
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

## The page without its ids

`routePattern()` is the pattern of the active route: `/meetings/:id` on `/meetings/42?tab=notes`. Use it wherever a page is reported, such as a log entry or an error report, so that no id or query leaves the app.

```ts
readonly page = routePattern();
```

The signal does not change between two pages of one pattern. To count navigations, use `routePatternOf()` on the router's events. [Analytics](./analytics) already does.

## A router without the address bar

Some pages do not own their URL: a browser extension's popup, an embedded widget, a dialog with routes of its own. `provideMemoryLocation()` keeps the router's history in memory.

```ts
import { provideRouter } from '@angular/router';
import { provideMemoryLocation } from '@telperion/ng-pack/router';

bootstrapApplication(Popup, {
  providers: [provideRouter(routes), provideMemoryLocation({ url: '/welcome' })],
});
```

`routerLink`, guards and `Location.back()` work as usual, through the app's own history. The browser's Back button does not move it, and a reload starts at `url` again. Keep what must survive a reload in a [storage signal](./storage).

## More than one router on the page

An Angular app inside another app, or in a site that changes pages without a reload, shares the address bar with it. `provideBasePathRouting()` keeps its router below one path and away from every other URL.

```ts
import { provideBasePathRouting } from '@telperion/ng-pack/router';

bootstrapApplication(Calendar, {
  providers: [provideRouter(routes), provideBasePathRouting('/app/calendar')],
});
```

Write the routes as if the app lived at `/`. `APP_BASE_HREF` alone does not do this: the router would still hear the Back that leaves `/app/calendar`, take `/app` for a page of its own and show its not-found route.

An Angular [micro frontend](./micro-frontends) made with `createNgMfe()` has this already, and works on the address bar of its shell.

## Links in content from elsewhere

A plain `<a href>` in HTML from a server loads the whole app again. `[tngPlainLinks]` sends such links through the router:

```html
<article tngPlainLinks [innerHTML]="html()"></article>
```

Links to other origins, with a `target` or `download`, and clicks that open a new tab are left to the browser. When the content links to files of the same origin, say which addresses are pages: `[tngPlainLinks]="isPage"`.

## Animated navigations

`routeTransitionTypes()` names each navigation for the styles, by the routes it goes between: see [View transitions](./view-transitions#navigations).
