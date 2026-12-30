## @telperion/ng-pack/mfe

[`@telperion/ng-pack/mfe`](/ng-pack/mfe) is the Angular layer over this contract. Either side can be Angular, and the other side does not have to know.

## An Angular app as a remote

`createNgMfe` returns the `bootstrap` function. It is `bootstrapApplication` with the config built from what the shell passes:

```ts
import { createNgMfe } from '@telperion/ng-pack/mfe';

export const bootstrap = createNgMfe<ShellContext>(Calendar, ({ context }) => ({
  providers: [
    provideRouter(routes, withEnabledBlockingInitialNavigation()),
    provideHttpClient(),
    { provide: SHELL, useValue: context },
  ],
}));
```

- Every mount is an application of its own, destroyed on unmount.
- The router works on the shell's [address bar](./address), below the shell's `basePath`, so write the routes as if the app lived at `/`. When the shell refuses a navigation, the router returns to where the shell is.
- `Title`, and so the `title` of a route, names the shell's page.
- With `withEnabledBlockingInitialNavigation()` the shell's loading state stays until the first page is there.
- Leave `provideBrowserGlobalErrorListeners()` to the shell: it listens to the whole page.

## Remotes in an Angular template

`provideMfeOutlet` says once how to load a remote and what to hand to it:

```ts
provideMfeOutlet(() => {
  const shell = inject(SHELL);

  return {
    load: (remote, signal) => importMfe(shell.remotes[remote], { signal }),
    contexts: { 1: () => shell },
  };
});
```

`<tng-mfe-outlet>` then mounts one, of any framework, with templates for the [loading and error states](./states):

```html
<tng-mfe-outlet remote="calendar" path="calendar">
  <ng-template tngMfeLoading><p role="status">Loading…</p></ng-template>
  <ng-template tngMfeError let-retry="retry">
    <p role="alert">Could not open the calendar.</p>
    <button type="button" (click)="retry()">Try again</button>
  </ng-template>
</tng-mfe-outlet>
```

It gives the remote the app's `Router` as its address bar and Angular's `Title`, and reports a failure to the app's `ErrorHandler`.

To give a remote every path below its own, use a wildcard child route. The page stays while the remote navigates:

```ts
export const routes: Routes = [
  { path: 'calendar', children: [{ path: '**', component: CalendarPage }] },
];
```

## Unsaved work

With `@telperion/ng-pack/draft` on both sides, the person is asked once before something unsaved is lost, wherever they go. The shell guards the route **around** the wildcard, as the wildcard's own route changes with every page of the remote:

```ts
{ path: 'calendar', ...Drafts.guard(), children: [{ path: '**', component: CalendarPage }] }
```

It gives its group to the remotes, and the remote makes its own a part of it. The remote guards its routes as any app does:

```ts
// Shell
provideMfeOutlet(() => {
  const drafts = inject(Drafts).group;

  return { load, contexts: { 1: () => ({ drafts }) } };
});

// Remote
createNgMfe<ShellContext>(Calendar, ({ context }) => ({
  providers: [provideRouter(routes), provideDrafts({ parent: context.drafts })],
}));
```

## Requests

A remote can send its requests through the shell, so that the access token never leaves it: `ApiSession.fetch` of `@telperion/ng-pack/http` in the shell, and `provideApi({ services, fetch: context.fetch })` in the remote.

See its [API reference](/ng-pack/mfe) for the details.
