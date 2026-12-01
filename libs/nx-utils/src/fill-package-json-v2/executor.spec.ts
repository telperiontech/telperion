import type { ExecutorContext } from '@nx/devkit';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import executor from './executor';

const REQUIRED_ORDER = ['types', 'import', 'require', 'node', 'default'];

async function writeJson(path: string, data: unknown) {
  await writeFile(path, JSON.stringify(data, null, 2), 'utf-8');
}

const FORMAT_EXTENSIONS = ['.js', '.cjs', '.d.ts', '.d.cts'];

function manifestFor(names: string[]) {
  return {
    schemaVersion: 1,
    name: 'lib',
    version: '0.0.0',
    formats: ['esm', 'cjs', 'dts', 'dcts'],
    generatedAt: '',
    entries: names.map((name) => ({
      name,
      sourcePath: `src/${name}.ts`,
      outputs: { esm: `${name}.js`, cjs: `${name}.cjs`, dts: `${name}.d.ts`, dcts: `${name}.d.cts` },
    })),
  };
}

describe('FillPackageJsonV2 Executor', () => {
  let root: string;
  let context: ExecutorContext;
  const outputPath = 'dist/lib';

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'fill-pkg-v2-'));
    await mkdir(join(root, 'libs/lib'), { recursive: true });
    await mkdir(join(root, outputPath), { recursive: true });
    await writeJson(join(root, 'package.json'), { name: 'root', license: 'MIT' });
    context = {
      root,
      cwd: root,
      isVerbose: false,
      projectName: 'lib',
      projectsConfigurations: { version: 2, projects: { lib: { root: 'libs/lib' } } },
    } as unknown as ExecutorContext;
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  /** Create the per-format output files of `paths` (extension-less) in the dist folder. */
  async function emit(paths: string[]) {
    await Promise.all(
      paths
        .flatMap((p) => FORMAT_EXTENSIONS.map((ext) => join(root, outputPath, `${p}${ext}`)))
        .map(async (file) => {
          await mkdir(join(file, '..'), { recursive: true });
          await writeFile(file, '', 'utf-8');
        }),
    );
  }

  async function readOutput() {
    return JSON.parse(await readFile(join(root, outputPath, 'package.json'), 'utf-8'));
  }

  it('emits manifest-based exports in spec order', async () => {
    await writeJson(join(root, 'libs/lib/package.json'), { name: '@x/lib', type: 'module' });
    await writeJson(join(root, outputPath, '.build-manifest.json'), manifestFor(['index', 'sub/thing']));
    await emit(['index', 'sub/thing']);

    const result = await executor({ outputPath, populateExports: {} }, context);
    expect(result.success).toBe(true);

    const { exports } = await readOutput();
    for (const entry of Object.values(exports)) {
      expect(Object.keys(entry as object)).toEqual(REQUIRED_ORDER);
    }
    expect(exports['.'].import).toBe('./index.js');
  });

  it('emits template-based exports in spec order even for alphabetical input', async () => {
    await writeJson(join(root, 'libs/lib/package.json'), { name: '@x/lib', _exports: ['a', 'b/'] });
    await emit(['index', 'a', 'b/index']);

    const result = await executor(
      {
        outputPath,
        populateExports: {
          source: 'exports',
          dcts: false,
          exports: ['default', 'import', 'node', 'require', 'types'],
        },
      },
      context,
    );
    expect(result.success).toBe(true);

    const { exports } = await readOutput();
    expect(Object.keys(exports)).toEqual(['.', './a', './b']);
    for (const entry of Object.values(exports)) {
      expect(Object.keys(entry as object)).toEqual(REQUIRED_ORDER);
    }
  });

  it('fails instead of writing a mis-ordered hand-written exports entry', async () => {
    await writeJson(join(root, 'libs/lib/package.json'), {
      name: '@x/lib',
      exports: { './extra': { default: './extra.cjs', types: './extra.d.ts' } },
    });

    const result = await executor({ outputPath, populateExports: false }, context);
    expect(result.success).toBe(false);
  });

  it('exports every _exports subpath the manifest lists', async () => {
    await writeJson(join(root, 'libs/lib/package.json'), { name: '@x/lib', _exports: ['fifo-promise'] });
    await writeJson(join(root, outputPath, '.build-manifest.json'), manifestFor(['index', 'fifo-promise']));
    await emit(['index', 'fifo-promise']);

    const result = await executor({ outputPath, populateExports: {} }, context);
    expect(result.success).toBe(true);

    const pkg = await readOutput();
    expect(Object.keys(pkg.exports)).toEqual(['.', './fifo-promise']);
    expect(Object.keys(pkg.exports['./fifo-promise'])).toEqual(REQUIRED_ORDER);
    expect(pkg._exports).toBeUndefined();
  });

  it('fails when an _exports subpath is missing from the manifest', async () => {
    await writeJson(join(root, 'libs/lib/package.json'), { name: '@x/lib', _exports: ['fifo-promise'] });
    await writeJson(join(root, outputPath, '.build-manifest.json'), manifestFor(['index']));
    await emit(['index', 'fifo-promise']);

    const result = await executor({ outputPath, populateExports: {} }, context);
    expect(result.success).toBe(false);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('"./fifo-promise"'));
  });

  it('fails when an export target is not in the output folder', async () => {
    await writeJson(join(root, 'libs/lib/package.json'), { name: '@x/lib', _exports: ['a'] });
    await emit(['index']);

    const result = await executor({ outputPath, populateExports: { source: 'exports' } }, context);
    expect(result.success).toBe(false);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('"./a.js"'));
  });
});
