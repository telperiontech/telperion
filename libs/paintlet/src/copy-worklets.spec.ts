// @vitest-environment node
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copyWorklets, WORKLETS_DIR } from '../bin/copy-worklets.mjs';

const BIN = resolve(__dirname, '../bin');

describe('copyWorklets', () => {
  let root: string;
  let source: string;
  let target: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'tp-paintlet-'));
    source = join(root, 'worklets');
    target = join(root, 'app', 'src', 'paintlets');

    await mkdir(source);
    await Promise.all([
      writeFile(join(source, 'tp-a.js'), 'new a'),
      writeFile(join(source, 'tp-b.js'), 'new b'),
      writeFile(join(source, 'README.txt'), 'not a worklet'),
      mkdir(join(source, 'nested.js')),
    ]);
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it('creates the target folder and copies the worklet modules into it', async () => {
    expect(await copyWorklets(target, source)).toEqual(['tp-a.js', 'tp-b.js']);
    expect((await readdir(target)).sort()).toEqual(['tp-a.js', 'tp-b.js']);
    expect(await readFile(join(target, 'tp-b.js'), 'utf8')).toBe('new b');
  });

  it('overwrites stale copies and keeps other files', async () => {
    await mkdir(target, { recursive: true });
    await Promise.all([writeFile(join(target, 'tp-a.js'), 'old a'), writeFile(join(target, 'my-paintlet.js'), 'mine')]);

    await copyWorklets(target, source);

    expect(await readFile(join(target, 'tp-a.js'), 'utf8')).toBe('new a');
    expect(await readFile(join(target, 'my-paintlet.js'), 'utf8')).toBe('mine');
  });

  it('reads from the package worklets folder next to bin by default', () => {
    expect(resolve(WORKLETS_DIR)).toBe(resolve(BIN, '../worklets'));
  });
});

describe('tp-paintlet', () => {
  const run = (bin: string, args: string[], cwd?: string) =>
    promisify(execFile)(process.execPath, [join(bin, 'tp-paintlet.mjs'), ...args], { cwd });

  it('copies the worklets of its own package, whatever the working directory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tp-paintlet-'));
    const bin = join(root, 'node_modules', '@telperion', 'paintlet', 'bin');
    const app = join(root, 'app');

    try {
      await Promise.all([bin, join(bin, '..', 'worklets'), app].map(dir => mkdir(dir, { recursive: true })));
      await Promise.all([
        ...['tp-paintlet.mjs', 'copy-worklets.mjs'].map(async file => writeFile(join(bin, file), await readFile(join(BIN, file)))),
        writeFile(join(bin, '..', 'worklets', 'tp-a.js'), 'a'),
      ]);

      const { stdout } = await run(bin, ['copy', 'src/paintlets'], app);

      expect(stdout).toContain('tp-a.js');
      expect(await readFile(join(app, 'src', 'paintlets', 'tp-a.js'), 'utf8')).toBe('a');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it.each([[[]], [['copy']], [['move', 'dir']], [['copy', 'a', 'b']], [['--help']]])('prints the usage and fails for %j', async args => {
    await expect(run(BIN, args)).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('Usage: tp-paintlet copy <dir>') });
  });
});
