import { ExecutorContext } from '@nx/devkit';
import { existsSync } from 'fs';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import sharp = require('sharp');

import executor from './executor';
import { resizeTargets } from './resize-targets';
import { CopyExecutorSchema } from './schema';

vi.setConfig({ testTimeout: 20_000 });

describe('Copy Executor', () => {
  let root: string;
  const context = () =>
    ({
      root,
      cwd: root,
      isVerbose: false,
      projectName: 'app',
      projectGraph: { nodes: { app: { data: { root: 'apps/app' } } }, dependencies: {} },
    }) as unknown as ExecutorContext;
  const write = async (path: string, content: string | Buffer) => {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  };
  const read = (path: string) => readFile(join(root, path), 'utf-8');
  const run = (options: CopyExecutorSchema) => executor(options, context());

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nx-utils-copy-'));
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it('copies the files a glob matches, reading ./ paths from the project root', async () => {
    await write('apps/app/assets/a.min.css', 'a');
    await write('apps/app/assets/b.txt', 'b');

    await expect(run({ input: './assets/*', output: 'dist/app' })).resolves.toEqual({ success: true });

    expect(await read('dist/app/a.min.css')).toBe('a');
    expect(await read('dist/app/b.txt')).toBe('b');
  });

  it('copies directories recursively and honours the output of an input', async () => {
    await write('apps/app/static/nested/file.txt', 'nested');

    await expect(run({ input: [{ path: './static', output: './out' }], output: 'dist/app' })).resolves.toEqual({ success: true });

    expect(await read('apps/app/out/static/nested/file.txt')).toBe('nested');
  });

  it('replaces text, resolving #{NAME} from the workspace and project .env files', async () => {
    await write('.env', 'VERSION=workspace\nCHANNEL=stable\n');
    await write('apps/app/.env', 'VERSION=1.2.3\n');
    await write('apps/app/config.js', 'const version = "__VERSION__"; const channel = "__CHANNEL__"; // __VERSION__');

    const result = await run({
      input: { path: './config.js', replace: { '/__VERSION__/g': '#{VERSION}', __CHANNEL__: '#{CHANNEL}-#{CHANNEL}' } },
      output: 'dist/app',
    });

    expect(result).toEqual({ success: true });
    expect(await read('dist/app/config.js')).toBe('const version = "1.2.3"; const channel = "stable-stable"; // 1.2.3');
    expect(process.env['CHANNEL']).toBeUndefined();
  });

  it('fails instead of writing undefined for a variable that is not set', async () => {
    await write('apps/app/config.js', 'X');

    await expect(run({ input: { path: './config.js', replace: { X: '#{NOT_SET_ANYWHERE}' } }, output: 'dist/app' })).resolves.toEqual({ success: false });
    expect(existsSync(join(root, 'dist/app/config.js'))).toBe(false);
  });

  it('resizes images in every form of the option, keeping multi-dot names', async () => {
    await mkdir(join(root, 'apps/app'), { recursive: true });
    await sharp({ create: { width: 8, height: 8, channels: 3, background: '#ff0000' } }).png().toFile(join(root, 'apps/app/logo.min.png'));

    const result = await run({
      input: [
        { path: './logo.min.png', output: 'dist/square', resize: 4 },
        { path: './logo.min.png', output: 'dist/pair', resize: [6, 2] },
        { path: './logo.min.png', output: 'dist/many', resize: { '2x2': '{name}-2.{ext}', '3x5': '{name}-3x5.{ext}' } },
      ],
    });
    const size = async (path: string) => {
      const { width, height } = await sharp(join(root, path)).metadata();

      return [width, height];
    };

    expect(result).toEqual({ success: true });
    expect(await size('dist/square/logo.min.png')).toEqual([4, 4]);
    expect(await size('dist/pair/logo.min.png')).toEqual([6, 2]);
    expect(await size('dist/many/logo.min-2.png')).toEqual([2, 2]);
    expect(await size('dist/many/logo.min-3x5.png')).toEqual([3, 5]);
  });

  it('fails when an image can not be resized', async () => {
    await write('apps/app/broken.png', 'not an image');

    await expect(run({ input: { path: './broken.png', resize: 4 }, output: 'dist/app' })).resolves.toEqual({ success: false });
  });

  it('copies again when a watched file is saved by renaming', async () => {
    await write('apps/app/watched.txt', 'first');

    const done = run({ input: './watched.txt', output: 'dist/app', watch: true });

    await waitFor(async () => (await read('dist/app/watched.txt').catch(() => '')) === 'first');
    // Editors save by writing a temporary file and renaming it over the original
    await new Promise(resolve => setTimeout(resolve, 500));
    await write('apps/app/watched.txt.tmp', 'second');
    await rename(join(root, 'apps/app/watched.txt.tmp'), join(root, 'apps/app/watched.txt'));
    await waitFor(async () => (await read('dist/app/watched.txt')) === 'second');
    await write('apps/app/watched.txt', 'third');
    await waitFor(async () => (await read('dist/app/watched.txt')) === 'third');

    process.emit('SIGINT');

    await expect(done).resolves.toEqual({ success: true });
  });
});

describe('resizeTargets', () => {
  it('lifts every form into one list', () => {
    expect(resizeTargets(undefined)).toEqual([]);
    expect(resizeTargets(40)).toEqual([{ width: 40, height: 40, name: '{name}.{ext}' }]);
    expect(resizeTargets([80, 60])).toEqual([{ width: 80, height: 60, name: '{name}.{ext}' }]);
    expect(resizeTargets({ '20x10': 'a.{ext}' })).toEqual([{ width: 20, height: 10, name: 'a.{ext}' }]);
  });
});

async function waitFor(condition: () => Promise<boolean>, timeout = 8_000): Promise<void> {
  const deadline = Date.now() + timeout;

  while (!(await condition())) {
    if (Date.now() > deadline) {
      throw new Error('Timed out waiting for the condition');
    }

    await new Promise(resolve => setTimeout(resolve, 50));
  }
}
