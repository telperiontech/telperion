## Why a version

The `context` is what a shell and its remotes agree on, and they are deployed on their own. A change that old remotes cannot live with has to reach the shell first, while both kinds are around.

A remote says which version of the context it was written for. Without a word it is version 1:

```ts
export const contract = 2;
export const bootstrap: MfeBootstrap<ShellContextV2> = (host, { context }) => { /* … */ };
```

The shell makes the context for each version it serves:

```ts
mountMfe({
  contexts: {
    1: () => oldContext,
    2: ({ signal }) => createContext(signal),
  },
  // …
});
```

## Changing the contract

1. Add the new version to the shell, and deploy it. The old remotes still get version 1.
2. Move the remotes to version 2, one by one.
3. Take version 1 out of the shell.

A remote that asks for a version the shell does not serve is not started. The mount fails with a `MfeContractError`, which has the version it needs and those that are served.

Something new that no old remote has to know, such as another member, needs no new version.

## One context for each mount

The functions are called when a remote is mounted, for its version only. They get the `host` and `basePath` of the mount, and a `signal` that aborts when it is over, to end what the context holds. They may return a Promise.

## From version 1 of this library

Version 2 changed the options of `mountMfe` and what a remote receives. Move the shell first: remotes written for version 1 run in it as they are, as long as they do not write the address bar themselves.

| Version 1 | Version 2 |
| --- | --- |
| `context: shellContext` | `contexts: { 1: () => shellContext }` |
| – | `navigation`, required: `browserNavigation()`, or two members over your router. See [One address bar](./address) |
| – | `setTitle`, required: `title => (document.title = title)` |
| `mountMfe<ShellContext>(…)` | `mountMfe<{ 1: ShellContext }>(…)`, or leave it to the compiler |
| `load: () => import(url)` | `load: signal => importMfe(url, { signal })`, so that trying again works |
| A remote that never comes up loads forever | It fails after 20 seconds, see `timeLimit` |

Then the remotes: replace what your `context` had for navigation, titles, theme and language with the `navigation`, `setTitle`, `theme$` and `language$` that every remote gets, and take them out of the context with its next version.

A remote with a router that still writes the browser's history works, but the shell does not hear it. Move its router to `navigation`.
