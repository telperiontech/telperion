## Three states

| State | Meaning |
| --- | --- |
| `{ status: 'loading' }` | The module is loading, or the remote is starting |
| `{ status: 'ready' }` | The remote is up |
| `{ status: 'error', error }` | Loading or starting failed. Nothing of the remote is left in `host` |

`loading` comes synchronously on subscription, so there is always something to render. `MfeState` is a discriminated union: `error` is only there after a check of `status`.

```ts
function render(state: MfeState) {
  switch (state.status) {
    case 'loading':
      return showNotice('Loading…');
    case 'ready':
      return hideNotice();
    case 'error':
      return showNotice('Could not open the calendar.');
  }
}
```

Render the notice next to `host`, or in it: each mount only adds and removes its own box.

## Retrying

A failure is a value, not an error of the Observable, so a retry is a new subscription:

```ts
const state$ = retry$.pipe(
  startWith(undefined),
  switchMap(() => mountMfe(options)),
);
```

This calls `load` again. Whether that helps is up to the loader: some remember a file that failed to download until the page reloads. [`importMfe`](./loaders) does not; with one that does, offer a reload instead of a retry.

The [shell guide](./shell) has a live demo with a remote that fails on the first try.

## What can fail

| Error | Meaning |
| --- | --- |
| `MfeTimeoutError` | The remote was not up within `timeLimit` |
| `MfeStylesError` | One of its [stylesheets](./styles) did not load |
| `MfeContractError` | It asks for a [version](./versions) the shell does not serve. Trying again does not help |
| any other | What `load` or `bootstrap` failed with |

## Avoiding a flash

Remotes that are already downloaded start in a moment, and a loading notice that appears for a few milliseconds only flickers. Hold it back:

```ts
const notice$ = state$.pipe(
  switchMap(state => (state.status === 'loading' ? of(state).pipe(delay(200)) : of(state))),
);
```

## Reporting

The library logs nothing. Report the error where you show it:

```ts
state$.pipe(
  filter(state => state.status === 'error'),
).subscribe(({ error }) => reportError(error));
```

One failure has no subscriber left to hear it: a remote that fails to unmount. It is reported the way RxJS reports unhandled errors, through `config.onUnhandledError`, or as an uncaught error when that is not set.

```ts
import { config } from 'rxjs';

config.onUnhandledError = error => monitoring.capture(error);
```

## Testing a remote

`fakeShell` stands in for the shell in the tests of a remote, and tells what the remote did:

```ts
import { fakeShell } from '@telperion/mfe/testing';

const shell = fakeShell({ basePath: '/billing', url: '/billing/invoices', context });
const unmount = await bootstrap(host, shell.props);

shell.go('/billing/plan'); // as a click in the shell, or Back
expect(shell.title).toBe('Your plan');

shell.refuse(); // the next navigation the remote asks for
```

`shell.url` and `shell.history` have the addresses, `setTheme()` and `setLanguage()` change what is around the remote.
