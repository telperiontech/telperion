import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { writeFileAtomic } from './write-file-atomic';

describe('writeFileAtomic', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'write-file-atomic-'));
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it('writes text and bytes, and creates the parent directories', async () => {
    await writeFileAtomic(join(root, 'a/b/text.txt'), 'çay');
    await writeFileAtomic(join(root, 'a/b/bytes.bin'), Uint8Array.of(0, 255));

    expect(await readFile(join(root, 'a/b/text.txt'), 'utf8')).toBe('çay');
    expect([...(await readFile(join(root, 'a/b/bytes.bin')))]).toEqual([0, 255]);
    expect((await readdir(join(root, 'a/b'))).sort()).toEqual(['bytes.bin', 'text.txt']);
  });

  it('replaces a file whole', async () => {
    const path = join(root, 'file.txt');

    await writeFile(path, 'a much longer old content');
    await writeFileAtomic(path, 'new');

    expect(await readFile(path, 'utf8')).toBe('new');
    expect(await readdir(root)).toEqual(['file.txt']);
  });

  it('rejects and leaves no temporary file when the target cannot be replaced', async () => {
    const path = join(root, 'taken');

    await mkdir(join(path, 'content'), { recursive: true });

    await expect(writeFileAtomic(path, 'new')).rejects.toMatchObject({ syscall: 'rename' });
    expect(await readdir(root)).toEqual(['taken']);
    expect(await readdir(path)).toEqual(['content']);
  });

  // Windows knows no owner permissions
  (process.platform === 'win32' ? it.skip : it)('gives the file its mode', async () => {
    const path = join(root, 'secret.json');

    await writeFile(path, 'old', { mode: 0o644 });
    await writeFileAtomic(path, 'new', { mode: 0o600 });

    expect((await stat(path)).mode & 0o777).toBe(0o600);
  });
});
