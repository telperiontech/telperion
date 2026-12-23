import { Workspace } from './workspace';

/** The Nx version to test with: a dist-tag, major or version */
const NX_VERSION = process.env['E2E_NX_VERSION'] ?? 'latest';

describe(`@telperion/nx-utils in a new workspace with nx@${NX_VERSION}`, () => {
  let workspace: Workspace;

  beforeAll(async () => {
    workspace = await Workspace.create(NX_VERSION);
  });

  afterAll(() => workspace?.remove());

  /** Runs a target and shows its output when it fails */
  const succeeds = async (args: string, env?: Record<string, string>) => {
    const result = await workspace.nx(args, env);

    expect(result.success, result.output).toBe(true);

    return result;
  };

  it('lists its executors', async () => {
    const { output } = await succeeds('list @telperion/nx-utils');

    expect(output).toContain('ts-builder');
    expect(output).toContain('verify-exports');
  });

  it('infers the publish chain of a tagged library', async () => {
    const { stdout } = await succeeds('show project kit --json');
    const project = JSON.parse(stdout) as { targets: Record<string, unknown> };

    expect(Object.keys(project.targets)).toEqual(
      expect.arrayContaining(['build', 'publish', 'publish/prepare', 'publish/verify-exports', 'publish/verify-file-names', 'publish/to-npm']),
    );
  });

  it('prepares packages that Node can import and require', async () => {
    const versions = { PACKAGE_VERSION: '1.2.3' };

    await succeeds('run core:publish/prepare', versions);

    const { output } = await succeeds('run kit:publish/prepare', versions);

    expect(output).toMatch(/[1-9]\d* subpath imports of workspace packages/);

    const manifest = JSON.parse(await workspace.read('dist/libs/kit/package.json'));

    expect(manifest).toMatchObject({ name: '@acme/kit', version: '1.2.3', license: 'MIT', dependencies: { '@acme/core': '^1.0.0' } });
    expect(manifest.exports['.']).toMatchObject({ import: expect.any(String), require: expect.any(String) });
    expect(await workspace.read('dist/libs/kit/README.md')).toContain('# kit');

    const installed = await workspace.command('npm install --no-save --no-audit --no-fund --prefer-offline --install-links ./dist/libs/core ./dist/libs/kit');

    expect(installed.success, installed.output).toBe(true);

    await workspace.write('check.mjs', `import { newest } from '@acme/kit';\nconsole.log('esm', newest(['1', '2']));\n`);
    await workspace.write('check.cjs', `const { newest } = require('@acme/kit');\nconsole.log('cjs', newest(['1', '2']));\n`);

    const results = await Promise.all(['node check.mjs', 'node check.cjs'].map((command) => workspace.command(command)));

    expect(results.map(({ output: text }) => text.trim())).toEqual(['esm 2', 'cjs 2']);
  });

  it('fails a package that imports a subpath its workspace package does not export', async () => {
    const { success, output } = await workspace.nx('run broken:verify');

    expect(success).toBe(false);
    expect(output).toContain('@acme/core does not export "./missing"');
  });

  it('runs the small executors', async () => {
    const { output } = await succeeds('run-many -p tools -t copy parallel platform each budget');

    ['first acme', 'second acme', 'on any', 'item one', 'item two'].forEach((line) => expect(output).toContain(line));
    expect(await workspace.read('out/config.txt')).toContain('version=1.0.0');
  });
});
