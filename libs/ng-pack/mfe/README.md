# @telperion/ng-pack/mfe

Micro frontends in Angular, over the framework-agnostic contract of [`@telperion/mfe`](../../mfe/README.md): make an Angular app a remote, and mount remotes of any framework inside an Angular template.

| Export | For |
| --- | --- |
| `createNgMfe` | A remote written in Angular |
| `<tng-mfe-outlet>`, `provideMfeOutlet` | A shell written in Angular, or an Angular remote that holds other remotes |

## `createNgMfe`

Returns the `bootstrap` function a remote exposes. It is `bootstrapApplication(root, config)` with the config built from what the shell passes:

```typescript
import { provideRouter } from '@angular/router';
import { createNgMfe } from '@telperion/ng-pack/mfe';

export const bootstrap = createNgMfe<ShellContext>(Calendar, ({ context, basePath, host }) => ({
  providers: [
    provideRouter(routes),
    provideHttpClient(),
    { provide: SHELL, useValue: context },
  ],
}));
```

`createNgMfe<C>(root: Type<unknown>, config?: (props: NgMfeProps<C>) => ApplicationConfig): MfeBootstrap<C>`

- **One application per mount.** It runs in an element of its own inside `host`; unmounting destroys both. When the root component fails to start, the application is destroyed too.
- **Routing below the base path.** The router stays below the `basePath` the shell gives ([`provideBasePathRouting`](../router/README.md)), so write the routes as if the app lived at `/`.
- **Nothing else is provided.** Router, HTTP and the rest are the app's, with Angular's own functions.
- **Global error listeners belong to the shell.** `provideBrowserGlobalErrorListeners()` listens to the whole page, so every remote that provides it reports the same error once more.

### Titles

A route's `title` goes straight to `document.title`. To let the shell decide (e.g. to add the site's name), replace Angular's `Title` service:

```typescript
createNgMfe<ShellContext>(Calendar, ({ context }) => ({
  providers: [
    provideRouter(routes),
    {
      provide: Title,
      useValue: { setTitle: (title: string) => context.setTitle(title), getTitle: () => document.title },
    },
  ],
}));
```

A route without a `title` sets none, so a remote does not overwrite the title of a remote nested in it.

## `<tng-mfe-outlet>`

Tell the outlets once how to load a remote and what to hand to it. The function runs in an injection context:

```typescript
import { provideMfeOutlet } from '@telperion/ng-pack/mfe';

provideMfeOutlet(() => {
  const shell = inject(SHELL);

  return { load: remote => shell.loadRemote(remote), context: shell };
});
```

`load` returns the remote's module: Native Federation, Module Federation or a plain `import()`. Then, in a template:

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
- The remote is unmounted with the outlet, and replaced when an input changes.
- The templates are all there is to see: the outlet has no texts or styles besides `display: block`. Without a template, nothing shows in that state.
- `retry()` only tries again. Some loaders remember a file that failed to download until the page reloads; with one of those, call `location.reload()` in the template's handler instead.
- Errors are not logged; `let-error` is what failed.
- On the server only the loading template renders. The remote loads in the browser.

### A route for a remote

Hand the whole path below a remote to it with a wildcard child:

```typescript
export const routes: Routes = [
  { path: 'calendar', children: [{ path: '**', component: CalendarPage }] },
];
```

It matches `/calendar` and everything below it, and the page (with its remote) stays while the remote navigates. [`routePattern`](../router/README.md) reads it as `/calendar/**`; a custom `matcher` would read as `/`.
