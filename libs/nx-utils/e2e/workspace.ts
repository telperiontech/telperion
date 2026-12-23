import { exec } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

import { workspaceFiles } from './files';

const run = promisify(exec);
const PACKAGE = resolve(__dirname, '../../../dist/libs/nx-utils');

export interface CommandResult {
  readonly success: boolean;
  readonly stdout: string;
  /** stdout and stderr */
  readonly output: string;
}

/** An Nx workspace outside this repo, with the built package installed from its npm tarball */
export class Workspace {
  /** This process's environment without what the outer Nx run and package manager put in it */
  static readonly #env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:NX_|npm_|pnpm_|PACKAGE_VERSION$|NODE_PATH$|NODE_OPTIONS$|VITEST|NODE_ENV$)/i.test(name)));

  static async create(nxVersion: string): Promise<Workspace> {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'nx-utils-e2e-')));
    const workspace = new Workspace(join(root, 'acme'), root);
    const { stdout } = await run(`npm pack --json --pack-destination "${root}"`, { cwd: PACKAGE, env: Workspace.#env });
    const [{ filename }] = JSON.parse(stdout) as [{ filename: string }];
    const files = Object.entries(workspaceFiles(nxVersion, `../${filename}`));

    await Promise.all(files.map(([path, content]) => workspace.write(path, content)));
    await run('npm install --no-audit --no-fund --prefer-offline', { cwd: workspace.root, env: Workspace.#env, maxBuffer: Infinity });

    return workspace;
  }

  private constructor(
    readonly root: string,
    private readonly parent: string,
  ) {}

  /** Runs `nx <args>`; a failing command resolves with `success: false` */
  nx(args: string, env: Record<string, string> = {}): Promise<CommandResult> {
    return this.command(`npx --no-install nx ${args}`, { NX_DAEMON: 'false', NX_TUI: 'false', NX_DEFAULT_OUTPUT_STYLE: 'static', CI: 'true', NO_COLOR: '1', ...env });
  }

  command(command: string, env: Record<string, string> = {}): Promise<CommandResult> {
    return run(command, { cwd: this.root, env: { ...Workspace.#env, ...env }, maxBuffer: Infinity }).then(
      ({ stdout, stderr }) => ({ success: true, stdout, output: stdout + stderr }),
      ({ stdout, stderr }: { stdout: string; stderr: string }) => ({ success: false, stdout, output: stdout + stderr }),
    );
  }

  read(path: string): Promise<string> {
    return readFile(join(this.root, path), 'utf-8');
  }

  async write(path: string, content: string): Promise<void> {
    const file = join(this.root, path);

    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content, 'utf-8');
  }

  remove(): Promise<void> {
    return rm(this.parent, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
