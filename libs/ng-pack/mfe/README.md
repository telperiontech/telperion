# @telperion/ng-pack/mfe

Micro frontends in Angular, over the framework-agnostic contract of [`@telperion/mfe`](../../mfe/README.md): make an Angular app a remote, and mount remotes of any framework inside an Angular template.

| Export | For |
| --- | --- |
| `createNgMfe`, `provideMfe` | A remote written in Angular |
| `<tng-mfe-outlet>`, `provideMfeOutlet` | A shell written in Angular, or an Angular remote that holds other remotes |

## `createNgMfe`

Returns the `bootstrap` function a remote exposes. It is `bootstrapApplication(root, config)` with the config built from what the shell passes:

```typescript
import { provideRouter } from '@angular/router';
import { createNgMfe } from '@telperion/ng-pack/mfe';

export const bootstrap = createNgMfe<ShellContext>(Calendar, ({ context }) => ({
  providers: [
    provideRouter(routes),
    provideHttpClient(),
    { provide: SHELL, useValue: context },
  ],
}));
```

`createNgMfe<C>(root: Type<unknown>, config?: (props: NgMfeProps<C>) => ApplicationConfig): MfeBootstrap<C>`

- **One application per mount.** It runs in an element of its own inside `host`; unmounting destroys both. When the root component fails to start, the application is destroyed too.
- **What the shell passes.** The function gets the props of `@telperion/mfe` (`basePath`, `navigation`, `setTitle`, `theme$`, `language$`, `context`) and the `host` element.
- **Routing on the shell's address bar**, below the `basePath` the shell gives, so write the routes as if the app lived at `/`.
- **Nothing else is provided.** Router, HTTP and the rest are the app's, with Angular's own functions.
- **Global error listeners belong to the shell.** `provideBrowserGlobalErrorListeners()` listens to the whole page, so every remote that provides it reports the same error once more.

- **`Title` names the shell's page**, so the `title` of a route does too. A route without a `title` sets none, so a remote does not overwrite the title of a remote nested in it.
- **Ready means started.** Add `withEnabledBlockingInitialNavigation()` to `provideRouter` to have the shell's loading state stay until the first page is there.

### The address bar

The router reads the shell's address and asks the shell for every change, so there is one history. When the shell refuses to go somewhere, the router returns to where the shell is. `Location.back()` is the browser's Back.

### Testing a remote's pages

`provideMfe(props)` is what `createNgMfe` provides. With the `fakeShell` of `@telperion/mfe`:

```typescript
import { fakeShell } from '@telperion/mfe/testing';
import { provideMfe } from '@telperion/ng-pack/mfe';

const shell = fakeShell({ basePath: '/calendar', context: null });

TestBed.configureTestingModule({ providers: [provideRouter(routes), provideMfe(shell.props)] });
```

## `<tng-mfe-outlet>`

Tell the outlets once how to load a remote and what to hand to it. The function runs in an injection context:

```typescript
import { provideMfeOutlet } from '@telperion/ng-pack/mfe';

provideMfeOutlet(() => {
  const shell = inject(SHELL);

  return {
    load: (remote, signal) => importMfe(shell.remotes[remote], { signal }),
    contexts: { 1: () => shell },
  };
});
```

| Option | |
| --- | --- |
| `load(remote, signal)` | Returns the remote's module: `importMfe` of `@telperion/mfe`, Native Federation or Module Federation |
| `contexts` | Makes the shell's services, for each version of the contract: `{ 1: ({ remote, basePath, data, host, signal }) => context }`. It may be asynchronous |
| `setTitle` | Shows a remote's title; Angular's `Title` by default |
| `isPage(url)` | Which addresses are pages of the app. Others a remote links to, such as files, are loaded as a document |
| `navigation` | The address bar, for a shell without Angular's `Router` |
| `timeLimit` | How long a remote may take to load and start, 20 seconds by default |

Then, in a template:

```typescript
import { MfeErrorDirective, MfeLoadingDirective, MfeOutletComponent } from '@telperion/ng-pack/mfe';

@Component({
  imports: [MfeOutletComponent, MfeLoadingDirective, MfeErrorDirective],
  template: `
    <tng-mfe-outlet remote="calendar" path="calendar">
      <ng-template tngMfeLoading><p role="status">Loading…</p></ng-template>
      <ng-template tngMfeError let-error let-retry="retry">
        <p role="alert">Could not open the calendar.</p>
        <button type="button" (click)="retry()">Try again</button>
      </ng-template>
    </tng-mfe-outlet>
  `,
})
export class CalendarPage {}
```

- `remote`: the name given to `load`. `path`: where the remote lives below this app's own base path; in an app under `/app`, `calendar` mounts it at `/app/calendar`.
- `[data]`: what the shell's context for this outlet needs to know, e.g. the item it shows. Another value mounts the remote again, so put a signal into it for what changes meanwhile.
- `part`: the remote is a section of a page that is not its own. Its title is ignored, and it hears every address.
- The remote is unmounted with the outlet, and replaced when an input changes.
- The app's `Router` is the remote's address bar. In a remote that holds other remotes, an address outside of it goes on to the shell around it.
- The templates are all there is to see: the outlet has no texts or styles besides `display: block`. Without a template, nothing shows in that state.
- `retry()` loads again. Some loaders remember a file that failed to download until the page reloads (`importMfe` does not); with one of those, call `location.reload()` in the template's handler instead.
- A failure is reported to the app's `ErrorHandler`; `let-error` is what failed.
- On the server only the loading template renders. The remote loads in the browser.

### A route for a remote

Hand the whole path below a remote to it with a wildcard child:

```typescript
export const routes: Routes = [
  { path: 'calendar', children: [{ path: '**', component: CalendarPage }] },
];
```

It matches `/calendar` and everything below it, and the page (with its remote) stays while the remote navigates. [`routePattern`](../router/README.md) reads it as `/calendar/**`; a custom `matcher` would read as `/`.

### Unsaved work

With [`@telperion/ng-pack/draft`](../draft/README.md) on both sides the person is asked once, wherever they go. Guard the route **around** the wildcard, whose own route changes with every page of the remote, and give the shell's group to the remotes:

```typescript
// Shell
{ path: 'calendar', ...Drafts.guard(), children: [{ path: '**', component: CalendarPage }] }

provideMfeOutlet(() => {
  const drafts = inject(Drafts).group;

  return { load, contexts: { 1: () => ({ drafts }) } };
});

// Remote
createNgMfe<ShellContext>(Calendar, ({ context }) => ({
  providers: [provideRouter(routes), provideDrafts({ parent: context.drafts })],
}));
```

### Requests through the shell

A remote does not need the access token: give it a `fetch` made with `ApiSession.fetch`, and let it call `provideApi({ services, fetch: context.fetch })`. See [`@telperion/ng-pack/http`](../http/README.md#requests-through-another-app).

## From ng-pack 6 to 7

- Needs `@telperion/mfe` 2.
- `provideMfeOutlet(() => ({ load, context }))` becomes `provideMfeOutlet(() => ({ load, contexts: { 1: () => context } }))`.
- A remote's router works on the shell's address bar by itself. Remove a `PlatformLocation`, `UrlHandlingStrategy` or `Title` of your own from the remote's providers.
- Failures reach the `ErrorHandler`: remove code that reports `let-error`.
- Move the shell first. A remote built with ng-pack 6 still runs in it, but writes the browser's history itself, so the shell's router does not hear it.
- A remote built with ng-pack 7 needs a shell that gives `navigation` and `setTitle`.
