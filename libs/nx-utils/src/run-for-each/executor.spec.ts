import { ExecutorContext } from '@nx/devkit';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import executor from './executor';

vi.setConfig({ testTimeout: 20_000 });

const context = { root: '', cwd: process.cwd(), isVerbose: false } as ExecutorContext;

describe('RunForEach Executor', () => {
  let dir: string;
  let log: string;
  const append = (text: string) => `node -e "require('fs').appendFileSync('${log}', '${text};')"`;
  const readLog = () => readFile(log, 'utf-8');

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'nx-utils-run-for-each-'));
    log = join(dir, 'log.txt').replace(/\\/g, '/');
  });

  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('runs the command for every item, one after another without parallel', async () => {
    const result = await executor({ command: append('<item>-<ITEM>'), items: ['a', 'b', 'c'], parallel: false }, context);

    expect(result).toEqual({ success: true });
    expect(await readLog()).toBe('a-a;b-b;c-c;');
  });

  it('runs the command for every file the glob matches, with platform variables', async () => {
    await writeFile(join(dir, 'one.min.js'), '');
    await writeFile(join(dir, 'two.js'), '');

    const result = await executor(
      { command: append('<fileName>.<fileExt>@<<where>>'), glob: `${dir.replace(/\\/g, '/')}/*.js`, platformVariables: { default: { where: 'any' } } },
      context,
    );

    expect(result).toEqual({ success: true });
    expect((await readLog()).split(';').filter(Boolean).sort()).toEqual(['one.min.js@any', 'two.js@any']);
  });

  it('returns success: false instead of throwing when a command fails', async () => {
    await expect(executor({ command: 'node -e "process.exit(<item>)"', items: ['0', '1'] }, context)).resolves.toEqual({ success: false });
  });

  it('stops at the first failure when not parallel', async () => {
    const result = await executor({ command: `node -e "require('fs').appendFileSync('${log}', '<item>;'); process.exit(<item>)"`, items: ['0', '4', '0'], parallel: false }, context);

    expect(result).toEqual({ success: false });
    expect(await readLog()).toBe('0;4;');
  });

  it('needs exactly one of items or glob', async () => {
    await expect(executor({ command: 'echo' }, context)).resolves.toEqual({ success: false });
    await expect(executor({ command: 'echo', items: ['a'], glob: '*.none' }, context)).resolves.toEqual({ success: false });
  });
});
