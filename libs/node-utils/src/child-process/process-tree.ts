import { type ChildProcess, spawn, type SpawnOptions } from 'node:child_process';

/** How a process tree is spawned and ended on one platform */
interface ProcessTreePlatform {
  /** Spawn options that let {@link ProcessTree.kill} reach every process the child starts */
  readonly spawnOptions: SpawnOptions;
  /** Ends `child` and every process it started */
  kill(child: ChildProcess, signal: NodeJS.Signals | number): void;
}

/**
 * #### Process Tree
 *
 * Ends a child process together with every process it started, such as the program a shell runs for
 * `shell: true`, which `child.kill()` does not reach. {@link spawnLines} uses it when it is unsubscribed
 * or aborted.
 *
 * - On Windows, `taskkill /T /F` ends the whole tree. Windows has no signals: the processes are terminated.
 * - Elsewhere the signal goes to the child's process group, when the child leads one (spawned with
 *   `detached: true`, as {@link ProcessTree.spawnOptions} does), and to the child alone otherwise.
 *
 * ```typescript
 * import { spawn } from 'node:child_process';
 * import { ProcessTree } from '@telperion/node-utils/child-process';
 *
 * const child = spawn('pnpm nx serve api', { shell: true, ...ProcessTree.spawnOptions });
 *
 * ProcessTree.kill(child); // the shell, pnpm, nx and the server
 * ```
 */
export class ProcessTree {
  static readonly #platforms: Readonly<Record<'win32' | 'posix', ProcessTreePlatform>> = {
    win32: {
      spawnOptions: { windowsHide: true },
      kill: ({ pid }) => {
        spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      },
    },
    posix: {
      spawnOptions: { detached: true },
      kill: (child, signal) => {
        try {
          // A negative pid is the process group the child leads
          process.kill(-child.pid!, signal);
        } catch {
          // The child leads no group (it was not spawned detached)
          child.kill(signal);
        }
      },
    },
  };

  static readonly #current = ProcessTree.#platforms[process.platform === 'win32' ? 'win32' : 'posix'];

  /**
   * Spawn options of this platform that let {@link ProcessTree.kill} reach the whole tree: `detached: true`
   * outside Windows (the child leads its own process group, so Ctrl+C in the terminal no longer reaches it:
   * end it yourself, e.g. on `interrupted()`), `windowsHide: true` on Windows
   */
  static readonly spawnOptions: Readonly<SpawnOptions> = ProcessTree.#current.spawnOptions;

  /**
   * Ends `child` and every process it started, unless it has already exited
   *
   * @param child The process to end
   * @param signal The signal outside Windows, a name or a number
   */
  static kill(child: ChildProcess, signal: NodeJS.Signals | number = 'SIGTERM'): void {
    if (child.exitCode === null && child.signalCode === null && child.pid !== undefined) {
      ProcessTree.#current.kill(child, signal);
    }
  }
}
