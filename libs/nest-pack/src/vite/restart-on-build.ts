import { spawn } from 'node:child_process';
import { once } from 'node:events';

import type { Plugin } from 'vite';

export interface RestartOnBuildOptions {
  /** The built file to run, relative to the working directory. Default: `dist/main.js` */
  entry?: string;
  /** Where the debugger listens, e.g. `0.0.0.0:9229`. Without it there is none */
  inspect?: string;
  /**
   * What runs the file, with Node's arguments. It gets a SIGTERM before the next start and has to end only when the
   * service did, so that its ports are free. Default: `run-service`, a command of Telperion's dev-containers image,
   * which also ends a service that is paused at a breakpoint
   */
  command?: string;
}

/**
 * Vite plugin that runs a service after each build of `vite build --watch`, and ends the running one first. Without
 * `--watch` it does nothing.
 */
export function restartOnBuild({ entry = 'dist/main.js', inspect, command = 'run-service' }: RestartOnBuildOptions = {}): Plugin {
  const args = [...[inspect].filter(Boolean).map((address) => `--inspect=${address}`), '--enable-source-maps', entry];
  let stop = async (): Promise<unknown> => undefined;

  return {
    name: 'telperion:restart-on-build',
    apply: (config, { command }) => command === 'build' && Boolean(config.build?.watch),
    async closeBundle() {
      await stop();

      const service = spawn(command, args, { stdio: 'inherit' });
      const ended = once(service, 'exit').catch((error: Error) => this.warn(`${command} did not start: ${error.message}`));

      stop = () => {
        service.kill();

        return ended;
      };
    },
  };
}
