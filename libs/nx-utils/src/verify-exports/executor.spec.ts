import { ExecutorContext, logger } from '@nx/devkit';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import executor from './executor';

describe('VerifyExports Executor', () => {
  let root: string;
  let context: ExecutorContext;

  async function write(path: string, content: unknown) {
    const file = join(root, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, typeof content === 'string' ? content : JSON.stringify(content), 'utf-8');
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'verify-exports-'));
    context = {
      root,
      cwd: root,
      isVerbose: false,
      projectsConfigurations: {
        version: 2,
        projects: {
          consumer: { root: 'libs/consumer', targets: { build: { options: { outputPath: 'dist/libs/consumer' } } } },
          lib: { root: 'libs/lib', targets: { build: { options: { outputPath: 'dist/libs/lib' } } } },
        },
      },
    } as unknown as ExecutorContext;
    await write('libs/consumer/package.json', { name: '@telperion/consumer' });
    jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    jest.spyOn(logger, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  const run = () => executor({ outputPath: 'dist/libs/consumer' }, context);

  it('passes when the source package.json declares the subpath in _exports', async () => {
    await write('libs/lib/package.json', { name: '@telperion/lib', _exports: ['fifo-promise'] });
    await write('dist/libs/consumer/index.js', `import { F } from '@telperion/lib/fifo-promise';`);

    expect((await run()).success).toBe(true);
  });

  it('passes when the built package of the target exports the subpath', async () => {
    await write('libs/lib/package.json', { name: '@telperion/lib' });
    await write('dist/libs/lib/package.json', { name: '@telperion/lib', exports: { '.': './index.js', './a': './a.js' } });
    await write('dist/libs/consumer/index.d.ts', `export * from '@telperion/lib/a';`);

    expect((await run()).success).toBe(true);
  });

  it('passes for an unbuilt target whose ts-builder-v2 build auto-discovers the entry', async () => {
    (context.projectsConfigurations.projects['lib'] as { targets: unknown }).targets = {
      build: { executor: '@telperion/nx-utils:ts-builder-v2', options: { outputPath: 'dist/libs/lib' } },
    };
    await write('libs/lib/package.json', { name: '@telperion/lib' });
    await write('libs/lib/src/index.ts', 'export {};');
    await write('libs/lib/src/polyfills/index.ts', 'export {};');
    await write('libs/lib/src/polyfills/url-pattern.ts', 'export {};');
    await write(
      'dist/libs/consumer/index.d.ts',
      `import type { U } from '@telperion/lib/polyfills/url-pattern';\nexport * from '@telperion/lib/polyfills';`,
    );

    expect((await run()).success).toBe(true);
  });

  it('fails when the target does not export the subpath', async () => {
    await write('libs/lib/package.json', { name: '@telperion/lib', exports: { '.': './index.js' } });
    await write('dist/libs/consumer/sub/index.cjs', `const f = require('@telperion/lib/fifo-promise');`);

    expect((await run()).success).toBe(false);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('sub/index.cjs: "@telperion/lib/fifo-promise" — @telperion/lib does not export "./fifo-promise"'),
    );
  });

  it('fails when the imported package is not in the workspace', async () => {
    await write('dist/libs/consumer/index.js', `import '@telperion/unknown/thing';`);

    expect((await run()).success).toBe(false);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('not a project in this workspace'));
  });
});
