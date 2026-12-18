// glob-watcher ships no types: the part of its API watch-files.ts uses. It is CommonJS (`module.exports = watch`),
// which an ES import sees as the default export.
declare module 'glob-watcher' {
  import type { EventEmitter } from 'node:events';

  export interface GlobWatcherOptions {
    /** The directory relative globs are read from */
    readonly cwd?: string;
  }

  /** A chokidar watcher: emits `add`, `change` and `unlink` with the path of the file */
  export interface GlobWatcher extends EventEmitter {
    close(): Promise<void>;
  }

  export type GlobWatch = (globs: string | readonly string[], options?: GlobWatcherOptions) => GlobWatcher;

  const watch: GlobWatch;

  export default watch;
}
