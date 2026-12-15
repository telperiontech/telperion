import { ExecutorContext, logger } from '@nx/devkit';
import * as fs from 'node:fs/promises';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import executor from './executor';

describe('VerifyFileNames Executor', () => {
  let root: string;
  let context: ExecutorContext;

  async function write(path: string) {
    const file = join(root, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, '', 'utf-8');
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'verify-file-names-'));
    context = { root, cwd: root, isVerbose: false } as unknown as ExecutorContext;
    jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    jest.spyOn(logger, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  const run = () => executor({ outputPath: 'dist/lib' }, context);

  it('passes when every path is spelled one way', async () => {
    await write('dist/lib/LICENSE.md');
    await write('dist/lib/license/index.js');

    expect((await run()).success).toBe(true);
    expect(logger.error).not.toHaveBeenCalled();
  });

  // A case-insensitive filesystem (the one this may run on) cannot hold both, so the listing is given
  it('fails and names the paths when two differ only in case', async () => {
    jest
      .spyOn(fs, 'readdir')
      .mockResolvedValue(['LICENSE', 'license', 'license/index.js', 'index.js'] as unknown as Awaited<ReturnType<typeof fs.readdir>>);

    expect((await run()).success).toBe(false);
    expect(logger.error).toHaveBeenCalledWith('  - differ only in case: LICENSE, license');
  });
});
