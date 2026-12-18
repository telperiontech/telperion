// glob-watcher ships no types: the part of its API watch-files.ts uses
declare module 'glob-watcher' {
  import type { EventEmitter } from 'node:events';

  interface GlobWatcherOptions {
    /** The directory relative globs are read from */
    readonly cwd?: string;
  }

  /** A chokidar watcher: emits `add`, `change` and `unlink` with the path of the file */
  interface GlobWatcher extends EventEmitter {
    close(): Promise<void>;
  }

  function watch(globs: string | readonly string[], options?: GlobWatcherOptions): GlobWatcher;

  export = watch;
}
