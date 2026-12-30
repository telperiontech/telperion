# @telperion/mfe

Micro frontends without a framework of their own: the contract between a shell and its remotes, and one RxJS stream that mounts a remote and takes it down again.

- **Any framework on either side.** A remote is a function that starts an app in an element and returns what stops it.
- **Any loader.** Native Federation, Module Federation or a plain `import()`: the shell passes the function that loads the module.
- **One address bar.** Only the shell writes the browser's history. Remotes follow it and ask for changes, and their plain links work.
- **Deployed apart.** A remote says which version of the shell's services it was written for, and the shell serves several at once.
- **Nothing left behind.** A remote that is still loading when the user leaves is never started; one that was already starting is stopped as soon as it is up. Its styles leave with it.

## Installation

```bash
pnpm add @telperion/mfe rxjs
```

## The remote

A remote exposes a module with a `bootstrap` function of the type `MfeBootstrap`:

```tsx
import type { MfeBootstrap } from '@telperion/mfe';
import { createRoot } from 'react-dom/client';

export const bootstrap: MfeBootstrap<ShellContext> = (host, { basePath, navigation, setTitle, context }) => {
  const root = createRoot(host);

  setTitle('Calendar');
  root.render(<App basePath={basePath} navigation={navigation} shell={context} />);

  return () => root.unmount();
};
```

- `host`: an empty element for this remote only.
- `basePath`: the absolute path the remote is mounted under, e.g. `/calendar`.
- `navigation`: the address bar. `url$` has the current address and every later one below `basePath`; `navigate(url, { replace })` goes to any address of the site and answers whether the shell went there.
- `setTitle`: names the page.
- `theme$`, `language$`: `light` or `dark`, and the `lang`, of the page around the remote, now and on every change.
- `context`: whatever the shell offers its remotes (session, API addresses). Its type is yours; keep it in a package that the shell and the remotes share.

It may return the unmount function or a Promise of it.

Next to `bootstrap`, the module may have:

```ts
/** In the page exactly while the remote is, and loaded before it starts */
export const styles = [new URL('./remote.css', import.meta.url)];
/** The version of the shell's `context` it was written for; 1 without it */
export const contract = 2;
```

The styles apply to the whole page, so put their rules into `@scope (<the remote's root element>)`.

## The shell

```typescript
import { browserNavigation, importMfe, mountMfe } from '@telperion/mfe';

const subscription = mountMfe({
  load: signal => importMfe('https://calendar.example.com/remote.js', { signal }),
  host: document.querySelector('main')!,
  basePath: '/calendar',
  navigation: browserNavigation(), // or two members over your router
  setTitle: title => (document.title = `${title} – Example`),
  contexts: { 1: () => shellContext },
}).subscribe(state => render(state));

subscription.unsubscribe(); // takes the remote down
```

| State | Meaning |
| --- | --- |
| `{ status: 'loading' }` | The module is loading or the remote is starting |
| `{ status: 'ready' }` | The remote is up |
| `{ status: 'error', error }` | Loading or starting failed; nothing of the remote is in `host` |

| Option | |
| --- | --- |
| `load(signal)` | Returns the remote's module, or a Promise of it. The signal aborts when the mount is over |
| `host` | The element the remote is added to |
| `basePath` | The absolute path it is mounted under |
| `navigation` | The address bar. `browserNavigation({ isPage })` is the browser's own history |
| `setTitle` | Shows the title a remote gave |
| `contexts` | Makes the shell's services, for each version of the contract: `{ 1: ({ host, basePath, signal }) => context }`. It may be asynchronous |
| `timeLimit` | How long loading and starting may take, 20 seconds by default |
| `part` | The remote is a section of a page that is not its own: its title is ignored, and it hears every address |

Clicks on plain links (`<a href>`) in a remote go through `navigation`. Links with a `target` or `download`, to another origin, or handled by the remote itself are left alone.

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

Retrying calls `load` again. Whether that helps is up to the loader: some remember a file that failed to download until the page reloads. `importMfe` asks for another address after a failure (`remote.js?retry=1`), so a retry helps.

### Errors

A remote that is not up in time fails with a `MfeTimeoutError`, one whose stylesheet does not load with a `MfeStylesError`, and one that asks for a version of the contract the shell does not serve with a `MfeContractError`.

Nothing is logged: log the `error` state where you show it. A remote that fails to unmount has nobody listening any more, so that error is reported as an unhandled RxJS error (`config.onUnhandledError`).

## Testing a remote

```ts
import { fakeShell } from '@telperion/mfe/testing';

const shell = fakeShell({ basePath: '/billing', url: '/billing/invoices', context });
const unmount = await bootstrap(host, shell.props);

shell.go('/billing/plan');
expect(shell.title).toBe('Your plan');
```

## From 1.x to 2.0

Move the shell first; remotes written for 1.x run in it as they are.

1. In the shell, replace `context: shellContext` by `contexts: { 1: () => shellContext }`, and add `navigation` and `setTitle`. `mountMfe<ShellContext>` becomes `mountMfe<{ 1: ShellContext }>`, or leave the type to the compiler.
2. A remote that never comes up is an error after 20 seconds now. Set `timeLimit` if one may take longer.
3. In the remotes, use `navigation`, `setTitle`, `theme$` and `language$` in place of what your `context` had for them.
4. A remote with a router that writes the browser's history itself still runs, but the shell does not hear it: move the router to `navigation`.

## API

| Entry point | Exports |
| --- | --- |
| `@telperion/mfe/mount-mfe` | `mountMfe`, the types `MountMfeOptions`, `MfeState`, `MfeContexts`, `MfeModuleFor`, `MfeMount` |
| `@telperion/mfe/import-mfe` | `importMfe` |
| `@telperion/mfe/browser-navigation` | `browserNavigation` |
| `@telperion/mfe/errors` | `MfeTimeoutError`, `MfeStylesError`, `MfeContractError` |
| `@telperion/mfe/contract` | The types `MfeBootstrap`, `MfeProps`, `MfeNavigation`, `MfeNavigateOptions`, `MfeTheme`, `MfeUnmount`, `MfeRemoteModule` |
| `@telperion/mfe/testing` | `fakeShell` |

The root entry `@telperion/mfe` exports all of them except `testing`.

## License

MIT
