import { ExecutorContext } from '@nx/devkit';
import { existsSync } from 'fs';
import { mkdir, mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import executor from './executor';
import { parallelCommands } from './parallel-command';
import { RunParallelExecutorSchema } from './schema';

vi.setConfig({ testTimeout: 30_000 });

/** A shell command that runs `script` with node; the script must not contain double quotes */
const node = (script: string, ...args: string[]) => [`node -e "${script}"`, ...args].join(' ');
const forward = (path: string) => path.replace(/\\/g, '/');

describe('RunParallel Executor', () => {
  let dir: string;
  const context = { projectName: 'app', targetName: 'serve', root: '', cwd: '', isVerbose: false } as unknown as ExecutorContext;
  const run = (options: RunParallelExecutorSchema) => executor(options, context);

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'nx-utils-run-parallel-'));
  });

  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('applies the default cwd to commands without their own', async () => {
    await mkdir(join(dir, 'own'));

    const result = await run({
      cwd: dir,
      commands: [node(`require('fs').writeFileSync('default.txt', '')`), { command: node(`require('fs').writeFileSync('own.txt', '')`), cwd: join(dir, 'own') }],
    });

    expect(result).toEqual({ success: true });
    expect(existsSync(join(dir, 'default.txt'))).toBe(true);
    expect(existsSync(join(dir, 'own', 'own.txt'))).toBe(true);
  });

  it('passes quoted arguments through the shell unchanged', async () => {
    await expect(run({ commands: [node(`process.exit(process.argv[1] === 'a b' ? 0 : 1)`, '"a b"')] })).resolves.toEqual({ success: true });
  });

  it('replaces every alias occurrence', async () => {
    const file = forward(join(dir, 'alias.txt'));
    const result = await run({ aliases: { word: 'hi' }, commands: [node(`require('fs').writeFileSync('${file}', '<<word>>-<<word>>')`)] });

    expect(result).toEqual({ success: true });
    expect(await readFile(file, 'utf-8')).toBe('hi-hi');
  });

  it('starts the next entry only once every command of the entry is ready', async () => {
    const marker = forward(join(dir, 'slow-ready'));
    const serve = (delay: number, file = '') =>
      node(`setTimeout(() => { ${file && `require('fs').writeFileSync('${file}', '');`} console.log('ready'); }, ${delay}); setInterval(() => {}, 1000)`);
    const result = await run({
      commands: [
        { command: [serve(50), serve(600, marker)], readyWhen: 'ready' },
        { command: node(`require('fs').existsSync('${marker}') ? console.log('checked') : process.exit(1)`), readyWhen: 'checked' },
      ],
    });

    expect(result).toEqual({ success: true });
  });

  it('stops a command once it is ready with stopWhenReady', async () => {
    const result = await run({
      commands: [{ command: node(`console.log('up'); setInterval(() => {}, 1000)`), readyWhen: 'up', stopWhenReady: true }, node('')],
    });

    // The last entry has no readyWhen, so this only resolves once the first command was stopped
    expect(result).toEqual({ success: true });
  });

  it('fails when a command exits with an error', async () => {
    await expect(run({ commands: [node('process.exit(3)')] })).resolves.toEqual({ success: false });
  });

  it('fails when a command exits before it is ready', async () => {
    await expect(run({ commands: [{ command: node(`console.log('nope')`), readyWhen: 'ready' }, node('')] })).resolves.toEqual({ success: false });
  });

  it('logs stderr once', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await run({ commands: [node(`console.error('only-once')`)] });

    const lines = [...error.mock.calls, ...log.mock.calls].map(args => args.join(' ')).filter(line => line.includes('only-once'));

    error.mockRestore();
    log.mockRestore();
    expect(lines).toHaveLength(1);
  });

  it('stops every command on Ctrl+C', async () => {
    const done = run({ commands: [node(`setInterval(() => {}, 1000)`)] });

    await new Promise(resolve => setTimeout(resolve, 300));
    process.emit('SIGINT');

    await expect(done).resolves.toEqual({ success: true });
  });
});

describe('parallelCommands', () => {
  it('lifts strings and objects into one shape', () => {
    expect(parallelCommands({ cwd: 'root', aliases: { a: '1' }, commands: ['x <<a>>', { command: ['y', 'z'], cwd: 'own', readyWhen: 'ok', stopWhenReady: true }] })).toEqual([
      { commands: ['x 1'], cwd: 'root', readyWhen: [], stopWhenReady: false },
      { commands: ['y', 'z'], cwd: 'own', readyWhen: ['ok'], stopWhenReady: true },
    ]);
  });
});
