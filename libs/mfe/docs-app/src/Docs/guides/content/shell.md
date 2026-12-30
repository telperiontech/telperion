## A mount is a subscription

`mountMfe` returns an Observable. Subscribing loads the remote and starts it; unsubscribing takes it down. In between, it emits how far the mount is.

```ts
import { browserNavigation, mountMfe } from '@telperion/mfe';

const subscription = mountMfe({
  load: () => import('./calendar/bootstrap'),
  host: document.querySelector('main')!,
  basePath: '/calendar',
  navigation: browserNavigation(),
  setTitle: title => (document.title = title),
  contexts: { 1: () => shellContext },
}).subscribe(state => render(state));

subscription.unsubscribe(); // takes the remote down
```

`load` returns the remote's module, or a Promise of it. The [loaders guide](./loaders) has one for each kind of federation. `navigation` is the [address bar](./address) shell and remotes share, and `contexts` has the shell's services by [version](./versions).

## Switching remotes

The Observable never completes while the remote is up, so `switchMap` replaces one remote with the next:

```ts
const state$ = route$.pipe(
  map(route => remotes[route]),
  distinctUntilChanged(),
  switchMap(({ load, basePath }) => mountMfe({ load, host, basePath, navigation, setTitle, contexts })),
);
```

`distinctUntilChanged` matters when the remote has a router of its own: navigation inside a remote must not mount it again.

Three remotes on one address bar, one of them unreachable at first. Follow the links between them, and go Back. Switch while one is still loading: it is never started, so it has nothing to unmount.

<!-- demo: shell -->

## What a mount guarantees

- **It ends.** A remote that is not up within 20 seconds is an error, a `MfeTimeoutError`. `timeLimit` changes that, and `Infinity` turns it off.
- **A remote that is gone is silent.** It neither navigates nor names the page.
- **A late remote is never started.** When the subscriber leaves while the module is loading, `bootstrap` is not called.
- **A remote that is starting is stopped.** When the subscriber leaves while `bootstrap` is running, its unmount function is called as soon as it is there.
- **A box for every mount.** The remote's `host` is a new `<div>` with `display: contents` inside yours. A remote that is slow to clean up never touches the next one, and other content of your element stays.
- **Unmounted first, removed second.** The remote's unmount function is called while its box is still in the page. A Promise it returns is not waited for.
