## A service as one build
`nestService(options)` are the Vite plugins that build a service as ES modules for Node: `dist/main.js`, npm packages imported, source maps on. With `vite build --watch` it also runs the service and restarts it after each build.

```typescript
// vite.config.ts
import { nestService } from '@telperion/nest-pack/vite';
import swc from 'unplugin-swc';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    swc.vite(), // writes the decorator metadata that Nest needs
    nestService({
      entries: { main: 'src/main.ts', cli: 'src/cli.ts' },
      bundle: [/^@shop\//],
      inspect: process.env['INSPECT'],
    }),
  ],
});
```

| Option | |
| --- | --- |
| `entries` | The files to build, by their name in `dist`. Default: `{ main: 'src/main.ts' }`. Code they share is beside them, without a hash in its name |
| `bundle` | Packages to build in, such as workspace libraries that ship TypeScript |
| `inspect` | Where the debugger listens while watching, e.g. `0.0.0.0:9229` |
| `command` | What runs the service while watching. Default: `run-service` |

What the config sets under `build` wins over the plugin, e.g. `build: { emptyOutDir: false }`.

`run-service` is a command of the [dev-containers](https://github.com/telperiontech/telperion/tree/main/apps/dev-containers#services-that-a-watcher-restarts) image. It ends the service for certain, also at a breakpoint or with an open SSE stream, so the next one finds its ports free. Outside those containers use `command: 'node'`.

## Only the restart
`restartOnBuild({ entry, inspect, command })` is the second half alone, for a build of your own.
