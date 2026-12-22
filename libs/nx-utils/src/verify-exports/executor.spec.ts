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
      projectName: 'consumer',
      projectsConfigurations: {
        version: 2,
        projects: {
          consumer: { root: 'libs/consumer', targets: { build: { options: { outputPath: 'dist/libs/consumer' } } } },
          lib: { root: 'libs/lib', targets: { build: { options: { outputPath: 'dist/libs/lib' } } } },
        },
      },
    } as unknown as ExecutorContext;
    await write('libs/consumer/package.json', { name: '@acme/consumer' });
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  const run = () => executor({ outputPath: 'dist/libs/consumer' }, context);

  it('passes when the source package.json declares the subpath in _exports', async () => {
    await write('libs/lib/package.json', { name: '@acme/lib', _exports: ['fifo-promise'] });
    await write('dist/libs/consumer/index.js', `import { F } from '@acme/lib/fifo-promise';`);

    expect((await run()).success).toBe(true);
  });

  it('passes when the built package of the target exports the subpath', async () => {
    await write('libs/lib/package.json', { name: '@acme/lib' });
    await write('dist/libs/lib/package.json', { name: '@acme/lib', exports: { '.': './index.js', './a': './a.js' } });
    await write('dist/libs/consumer/index.d.ts', `export * from '@acme/lib/a';`);

    expect((await run()).success).toBe(true);
  });

  it('passes for an unbuilt target whose ts-builder build auto-discovers the entry', async () => {
    (context.projectsConfigurations.projects['lib'] as { targets: unknown }).targets = {
      build: { executor: '@telperion/nx-utils:ts-builder', options: { outputPath: 'dist/libs/lib' } },
    };
    await write('libs/lib/package.json', { name: '@acme/lib' });
    await write('libs/lib/src/index.ts', 'export {};');
    await write('libs/lib/src/polyfills/index.ts', 'export {};');
    await write('libs/lib/src/polyfills/url-pattern.ts', 'export {};');
    await write(
      'dist/libs/consumer/index.d.ts',
      `import type { U } from '@acme/lib/polyfills/url-pattern';\nexport * from '@acme/lib/polyfills';`,
    );

    expect((await run()).success).toBe(true);
  });

  it('fails when the target does not export the subpath', async () => {
    await write('libs/lib/package.json', { name: '@acme/lib', exports: { '.': './index.js' } });
    await write('dist/libs/consumer/sub/index.cjs', `const f = require('@acme/lib/fifo-promise');`);

    expect((await run()).success).toBe(false);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('sub/index.cjs: "@acme/lib/fifo-promise" — @acme/lib does not export "./fifo-promise"'),
    );
  });

  it('fails when the imported package is not in the workspace', async () => {
    await write('dist/libs/consumer/index.js', `import '@acme/unknown/thing';`);

    expect((await run()).success).toBe(false);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('not a project in this workspace'));
  });

  it('checks workspace packages of any scope, or without one', async () => {
    await write('libs/lib/package.json', { name: 'lib', exports: { '.': './index.js' } });
    await write('dist/libs/consumer/index.js', `import 'lib/missing';`);

    expect((await run()).success).toBe(false);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('lib does not export "./missing"'));
  });

  it('accepts a subpath the target exports through a pattern', async () => {
    await write('libs/lib/package.json', { name: '@acme/lib', exports: { './icons/*': './icons/*.js' } });
    await write('dist/libs/consumer/index.js', `import '@acme/lib/icons/home';`);

    expect((await run()).success).toBe(true);
  });

  it('accepts a package of its own scope that is installed instead of in the workspace', async () => {
    await write('node_modules/@acme/design/package.json', { name: '@acme/design', exports: { './button': './button.js' } });
    await write('dist/libs/consumer/index.js', `import '@acme/design/button';`);

    expect((await run()).success).toBe(true);
  });

  it('takes another scope from the option', async () => {
    await write('dist/libs/consumer/index.js', `import '@other/unknown/thing';`);

    expect((await run()).success).toBe(true);
    expect((await executor({ outputPath: 'dist/libs/consumer', scope: '@other' }, context)).success).toBe(false);
  });

  describe('subpaths of other packages in ESM files', () => {
    beforeEach(async () => {
      await write('node_modules/@nestjs/common/package.json', { name: '@nestjs/common', main: 'index.js' });
      await write('node_modules/rxjs/package.json', { name: 'rxjs', exports: { '.': './index.js', './operators': './operators.js' } });
    });

    it('fails for an extensionless subpath of a package without an exports map', async () => {
      await write('dist/libs/consumer/internal/inject.js', `import { PARAMTYPES_METADATA } from '@nestjs/common/constants';`);

      expect((await run()).success).toBe(false);
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining(`internal/inject.js: "@nestjs/common/constants" — Node's ESM loader may not resolve it`),
      );
    });

    it('fails for a subpath an exports map does not list', async () => {
      await write('dist/libs/consumer/fesm/consumer.mjs', `import { x } from 'rxjs/internal/x';`);

      expect((await run()).success).toBe(false);
    });

    it('passes for exported subpaths, file paths with extensions and CommonJS files', async () => {
      await write(
        'dist/libs/consumer/index.js',
        `import { map } from 'rxjs/operators';\nimport { C } from '@nestjs/common/constants.js';\nimport { readFile } from 'node:fs/promises';`,
      );
      await write('dist/libs/consumer/index.cjs', `const c = require('@nestjs/common/constants');`);

      expect((await run()).success).toBe(true);
    });

    it('warns and passes for packages not installed in the workspace', async () => {
      await write('dist/libs/consumer/index.js', `import { Pool } from 'pg/lib/pool';`);

      expect((await run()).success).toBe(true);
      expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('pg is not installed in the workspace'));
    });
  });
});
