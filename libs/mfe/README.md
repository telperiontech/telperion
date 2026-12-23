# @telperion/mfe

Micro frontends without a framework of their own: the contract between a shell and its remotes, and one RxJS stream that mounts a remote and takes it down again.

- **Any framework on either side.** A remote is a function that starts an app in an element and returns what stops it.
- **Any loader.** Native Federation, Module Federation or a plain `import()`: the shell passes the function that loads the module.
- **Nothing left behind.** A remote that is still loading when the user leaves is never started; one that was already starting is stopped as soon as it is up.

## Installation

```bash
pnpm add @telperion/mfe rxjs
```

## The remote

A remote exposes a module with a `bootstrap` function of the type `MfeBootstrap`:

```tsx
import type { MfeBootstrap } from '@telperion/mfe';
import { createRoot } from 'react-dom/client';

export const bootstrap: MfeBootstrap<ShellContext> = (host, { basePath, context }) => {
  const root = createRoot(host);

  root.render(<App basePath={basePath} shell={context} />);

  return () => root.unmount();
};
```

- `host`: an empty element for this remote only.
- `basePath`: the absolute path the remote is mounted under, e.g. `/calendar`.
- `context`: whatever the shell offers its remotes (session, API addresses, navigation). Its type is yours; keep it in a package that the shell and the remotes share.

It may return the unmount function or a Promise of it.

## The shell

```typescript
import { mountMfe } from '@telperion/mfe';

const subscription = mountMfe<ShellContext>({
  load: () => loadRemote('calendar'),
  host: document.querySelector('main')!,
  basePath: '/calendar',
  context: shellContext,
}).subscribe(state => render(state));

subscription.unsubscribe(); // takes the remote down
```

| State | Meaning |
| --- | --- |
| `{ status: 'loading' }` | The module is loading or the remote is starting |
| `{ status: 'ready' }` | The remote is up |
| `{ status: 'error', error }` | Loading or starting failed; nothing of the remote is in `host` |

The remote stays mounted while the stream is subscribed. Every mount gets a box of its own in `host` (a `<div>` with `display: contents`), so a remote that is slow to start or to clean up never touches the next one, and other content of `host` stays.

### Switching remotes and retrying

Both are a new subscription:

```typescript
const state$ = route$.pipe(
  switchMap(route =>
    retry$.pipe(
      startWith(null),
      switchMap(() => mountMfe(optionsOf(route))),
    ),
  ),
);
```

Retrying calls `load` again. Whether that helps is up to the loader: some remember a file that failed to download until the page reloads, so an app may prefer to offer a reload.

### Errors

Nothing is logged: log the `error` state where you show it. A remote that fails to unmount has nobody listening any more, so that error is reported as an unhandled RxJS error (`config.onUnhandledError`).

## API

| Entry point | Exports |
| --- | --- |
| `@telperion/mfe/mount-mfe` | `mountMfe`, the types `MountMfeOptions`, `MfeState` |
| `@telperion/mfe/contract` | The types `MfeBootstrap`, `MfeProps`, `MfeUnmount`, `MfeRemoteModule` |

The root entry `@telperion/mfe` exports all of them.

## License

MIT
