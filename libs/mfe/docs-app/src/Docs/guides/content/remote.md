## One function

A remote exposes a module with a `bootstrap` function. It starts the app in the element it receives, and returns what takes the app down again. The type is `MfeBootstrap`; importing it adds nothing to the bundle.

```tsx
import type { MfeBootstrap } from '@telperion/mfe';
import { createRoot } from 'react-dom/client';

import type { ShellContext } from '@example/shell-context';
import { App } from './app';

export const bootstrap: MfeBootstrap<ShellContext> = (host, { basePath, navigation, setTitle, context }) => {
  const root = createRoot(host);

  setTitle('Calendar');
  root.render(<App basePath={basePath} navigation={navigation} shell={context} />);

  return () => root.unmount();
};
```

| It receives | What it is |
| --- | --- |
| `host` | An empty element for this remote only |
| `basePath` | The absolute path the remote is mounted under, e.g. `/calendar`. Its router stays below it |
| `navigation` | The address bar: `url$`, and `navigate()` for every change. See [One address bar](./address) |
| `setTitle` | Names the page |
| `theme$`, `language$` | The theme and the language of the page around it. See [Styles, theme and language](./styles) |
| `context` | What the shell offers its remotes: the session, API addresses |

## Without a framework

Anything that can start in an element can be a remote:

```ts
export const bootstrap: MfeBootstrap<ShellContext> = host => {
  const now = document.createElement('p');
  const ticking = timer(0, 1000).subscribe(() => (now.textContent = new Date().toLocaleTimeString()));

  host.append(now);

  return () => ticking.unsubscribe();
};
```

The shell removes `host` with everything in it, so the returned function only has to stop what would live on: subscriptions, timers, listeners on `window`, the framework's own root.

## Starting asynchronously

`bootstrap` may return a Promise of the unmount function. The shell shows its loading state until it resolves:

```ts
export const bootstrap: MfeBootstrap<ShellContext> = async (host, { context }) => {
  const messages = await loadMessages(context.locale);
  const app = startApp(host, messages);

  return () => app.stop();
};
```

When the user leaves in the meantime, the shell calls the unmount function as soon as the Promise resolves. A rejected Promise, or an error thrown by `bootstrap`, becomes the shell's [error state](./states).

## The context is a contract

The type of `context` is yours. Keep it in a package that the shell and the remotes share, and keep it small: every remote built against it has to be able to live with the next one. What it cannot live with is another [version](./versions).

Remotes are not isolated from the page. `host` is a plain element without a shadow root, so global CSS and globals on `window` are shared with the shell and the other remotes. A remote with [stylesheets](./styles) of its own names them next to `bootstrap`.

An Angular app needs no `bootstrap` written by hand; see the [Angular guide](./angular).
