import { ChildProcess, spawn, SpawnOptions } from 'child_process';

/**
 * How a child process and everything it started (a shell runs the real command as its own child)
 * is spawned and stopped on one platform
 */
interface ProcessTreePlatform {
  /** Spawn options that let `kill` reach the whole tree */
  readonly spawnOptions: SpawnOptions;
  /** Stops the process and every process it started */
  kill(child: ChildProcess): void;
}

/**
 * Stops whole process trees. Windows has no process groups, so `taskkill /T` walks the tree; on
 * other platforms the child leads its own process group, and the group gets the signal.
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
      kill: ({ pid }) => {
        try {
          process.kill(-pid!, 'SIGTERM');
        } catch {
          // The group is already gone
        }
      },
    },
  };

  static readonly #current = ProcessTree.#platforms[process.platform === 'win32' ? 'win32' : 'posix'];

  /** Spawn options of the current platform, for a child that {@link ProcessTree.kill} can stop */
  static readonly spawnOptions = ProcessTree.#current.spawnOptions;

  /** Stops `child` and every process it started, unless it has already exited */
  static kill(child: ChildProcess): void {
    if (child.exitCode === null && child.signalCode === null && child.pid !== undefined) {
      ProcessTree.#current.kill(child);
    }
  }
}
