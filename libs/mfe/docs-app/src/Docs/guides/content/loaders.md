## The shell chooses

`mountMfe` knows nothing about how a remote is built or found. It calls `load`, which returns a module with `bootstrap`, or a Promise of one. `load` is called on every subscription, so nothing is downloaded before a remote is needed. Its `signal` aborts when the mount is over.

## Plain import()

For remotes that are built together with the shell, `import()` is all it takes. The bundler splits the remote into chunks of its own:

```ts
mountMfe({ load: () => import('./calendar/bootstrap'), /* … */ });
```

A remote that is built and deployed on its own can be a plain ES module at an address:

```ts
import { importMfe } from '@telperion/mfe';

const load = (signal: AbortSignal) => importMfe('https://calendar.example.com/remote.js', { signal });
```

`importMfe` leaves the import to the browser, whatever the bundler. A browser may remember an `import()` that failed until the page reloads, so after a failure the next call asks for another address of the file (`remote.js?retry=1`). With the `signal` it also hears of a remote that loaded and then did not start.

Such a remote brings its own copy of every dependency. Federation is what lets separately built remotes share them.

## Native Federation

`initFederation` reads the manifest and resolves to a `loadRemoteModule` function:

```ts
import { initFederation } from '@softarc/native-federation-orchestrator';

const federation = initFederation({
  calendar: 'https://calendar.example.com/remoteEntry.json',
});

const load = async (): Promise<MfeRemoteModule<ShellContext>> => {
  const { loadRemoteModule } = await federation;

  return loadRemoteModule('calendar', './bootstrap');
};
```

The remote exposes its module as `./bootstrap` in its federation config. `@angular-architects/native-federation` has the same `initFederation` for Angular shells.

## Module Federation

The remote exposes the module in its bundler config:

```ts
import { ModuleFederationPlugin } from '@module-federation/enhanced/webpack';

new ModuleFederationPlugin({
  name: 'calendar',
  filename: 'remoteEntry.js',
  exposes: { './bootstrap': './src/bootstrap.tsx' },
  shared: { react: { singleton: true }, 'react-dom': { singleton: true } },
});
```

The shell loads it through the runtime. `loadRemote` is typed to return `null` as well, so turn that into an error:

```ts
import { createInstance } from '@module-federation/enhanced/runtime';

const federation = createInstance({
  name: 'shell',
  remotes: [{ name: 'calendar', entry: 'https://calendar.example.com/remoteEntry.js' }],
});

const load = async (): Promise<MfeRemoteModule<ShellContext>> => {
  const remote = await federation.loadRemote<MfeRemoteModule<ShellContext>>('calendar/bootstrap');

  if (!remote) throw new Error('The calendar exposes no bootstrap module');

  return remote;
};
```

A shell that is itself built with the plugin already has an instance: use `loadRemote` of `@module-federation/enhanced/runtime` instead of creating one.

## Mixing them

Every loader ends in the same module, so one shell can use them side by side:

```ts
const remotes: Record<string, () => Promise<MfeRemoteModule<ShellContext>>> = {
  calendar: loadCalendar, // Module Federation
  reports: loadReports, // Native Federation
  settings: () => import('./settings/bootstrap'),
};
```
