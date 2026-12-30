## Shell and remotes

A shell mounts remotes: apps that are built and deployed on their own. [`@telperion/mfe`](https://www.npmjs.com/package/@telperion/mfe) is the contract between them, one `bootstrap` function per remote, and it does not care about the framework on either side. `@telperion/ng-pack/mfe` has both ends for Angular:

| | For |
| --- | --- |
| `createNgMfe()` | a remote written in Angular |
| `<tng-mfe-outlet>` | a shell written in Angular, or a remote that holds other remotes |

What the shell hands to its remotes, the `context`, is yours. Keep its type and its token in a package they share:

```ts
export interface ShellContext {
  readonly apiBaseUrl: string;
  readonly user: Signal<User>;
}

export const SHELL = new InjectionToken<ShellContext>('SHELL');
```

## An Angular remote

`createNgMfe()` returns the `bootstrap` function the remote exposes. It is `bootstrapApplication()` with a config built from what the shell passes:

```ts
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { createNgMfe } from '@telperion/ng-pack/mfe';

export const bootstrap = createNgMfe<ShellContext>(Calendar, ({ context }) => ({
  providers: [provideRouter(routes), provideHttpClient(), { provide: SHELL, useValue: context }],
}));
```

- Every mount is an application of its own. Unmounting destroys it and removes its element.
- The router stays below the path the shell gives, so write the routes as if the app lived at `/`. See [Routing](./routing#more-than-one-router-on-the-page).
- Nothing else is provided. Leave `provideBrowserGlobalErrorListeners()` to the shell: it listens to the whole page, so every remote that has it reports the same error again.

- `Title`, and so the `title` of a route, names the shell's page.

The router works on the shell's address bar: it follows the shell, and asks it for every change. When the shell refuses, the router returns to where the shell is. In a test, `provideMfe(fakeShell({ basePath, context }).props)` gives a remote's pages the same.

## An Angular shell

Say once how a remote is loaded and what it gets. `load` returns the remote's module, from `importMfe()`, Native Federation or Module Federation. `contexts` makes what the remotes get, for each [version of the contract](https://www.npmjs.com/package/@telperion/mfe) the shell serves:

```ts
import { importMfe } from '@telperion/mfe';
import { provideMfeOutlet } from '@telperion/ng-pack/mfe';

provideMfeOutlet(() => {
  const shell = inject(SHELL);

  return {
    load: (remote, signal) => importMfe(`https://${remote}.example.com/remote.js`, { signal }),
    contexts: { 1: () => shell },
  };
});
```

Then place the outlet where the remote goes:

```ts
import { MfeErrorDirective, MfeLoadingDirective, MfeOutletComponent } from '@telperion/ng-pack/mfe';

@Component({
  selector: 'app-calendar-page',
  imports: [MfeOutletComponent, MfeLoadingDirective, MfeErrorDirective],
  template: `
    <tng-mfe-outlet remote="calendar" path="calendar">
      <ng-template tngMfeLoading><p role="status">Loading…</p></ng-template>
      <ng-template tngMfeError let-retry="retry">
        <p role="alert">Could not open the calendar.</p>
        <button type="button" (click)="retry()">Try again</button>
      </ng-template>
    </tng-mfe-outlet>
  `,
})
export class CalendarPage {}
```

`remote` is the name given to `load`, and `path` is where the remote lives below this app's own base path. The remote is unmounted with the outlet, and replaced when an input changes. The app's `Router` is its address bar, and its title is shown with `Title`.

The outlet has no texts or styles of its own: without a template for a state, nothing shows in it. What failed is `let-error` on the error template, and the app's `ErrorHandler` hears of it.

`retry()` calls `load` again. Some loaders remember a file that failed to download until the page reloads; `importMfe()` does not. With one that does, offer a reload instead.

On the server only the loading template renders. The remote loads in the browser.

## A route for a remote

Give the remote every URL below its path with a wildcard child:

```ts
export const routes: Routes = [
  { path: 'calendar', children: [{ path: '**', component: CalendarPage }] },
];
```

It matches `/calendar` and everything below it, and the page stays while the remote navigates inside it.

## Unsaved work

With [`Drafts`](./unsaved-changes) on both sides the person is asked once, wherever they go. The shell guards the route around the wildcard and gives its group to the remotes, and each remote makes its own group a part of it:

```ts
// Shell
{ path: 'calendar', ...Drafts.guard(), children: [{ path: '**', component: CalendarPage }] }

// Remote
provideDrafts({ parent: context.drafts })
```

The shell puts `inject(Drafts).group` into the context as `drafts`.
