import { ExecutorContext } from '@nx/devkit';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import executor from './executor';
import { globCommandParser } from './glob-command-parser';
import { WatchExecutorSchema } from './schema';

vi.setConfig({ testTimeout: 30_000 });

const context = { root: '', cwd: process.cwd(), isVerbose: false } as ExecutorContext;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('Watch Executor', () => {
  let dir: string;
  let log: string;
  const readLog = () => readFile(log, 'utf-8').catch(() => '');

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'nx-utils-watch-'));
    log = join(dir, 'log.txt').replace(/\\/g, '/');
  });

  afterEach(() => rm(dir, { recursive: true, force: true }));

  async function watching(options: WatchExecutorSchema, act: () => Promise<void>) {
    const done = executor(options, context);

    // Let chokidar finish its initial scan
    await sleep(700);

    try {
      await act();
    } finally {
      process.emit('SIGINT');
    }

    await expect(done).resolves.toEqual({ success: true });
  }

  it('runs the commands in order for added and changed files, with names and platform variables', async () => {
    const append = (text: string) => `node -e "require('fs').appendFileSync('${log}', '${text};')"`;

    await watching(
      {
        glob: `${dir.replace(/\\/g, '/')}/*.css`,
        command: [append('<fileName>|<fileExt>|<<suffix>>'), append('second')],
        platformVariables: { default: { suffix: 'default' }, [process.platform]: { suffix: 'here' } },
      },
      async () => {
        await writeFile(join(dir, 'a.min.css'), 'x');
        await waitFor(async () => (await readLog()) === 'a.min|css|here;second;');
        await writeFile(join(dir, 'a.min.css'), 'y');
        await waitFor(async () => (await readLog()) === 'a.min|css|here;second;a.min|css|here;second;');
      },
    );
  });

  it('does not start a run for a file before its previous run has finished', async () => {
    const slow = `node -e "const fs = require('fs'); fs.appendFileSync('${log}', 'start;'); setTimeout(() => fs.appendFileSync('${log}', 'end;'), 800)"`;

    await watching({ glob: `${dir.replace(/\\/g, '/')}/*.data`, command: slow }, async () => {
      await writeFile(join(dir, 'file.data'), '1');
      await waitFor(async () => (await readLog()).startsWith('start;'));
      await writeFile(join(dir, 'file.data'), '2');
      await waitFor(async () => (await readLog()) === 'start;end;start;end;');
    });
  });
});

describe('globCommandParser', () => {
  it('splits the extension at the last dot only', () => {
    expect(globCommandParser('<path> <fileName> <fileExt>', 'src/a.min.css')).toBe('src/a.min.css a.min css');
    expect(globCommandParser('<FILENAME>.<fileext>', 'Makefile')).toBe('Makefile.');
  });
});

async function waitFor(condition: () => Promise<boolean>, timeout = 10_000): Promise<void> {
  const deadline = Date.now() + timeout;

  while (!(await condition())) {
    if (Date.now() > deadline) {
      throw new Error('Timed out waiting for the condition');
    }

    await sleep(50);
  }
}
