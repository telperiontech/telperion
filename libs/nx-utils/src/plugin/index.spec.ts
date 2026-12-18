import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { CreateNodesContextV2 } from '@nx/devkit';

import { createNodesV2, type PublishPluginOptions } from './index';

/** Writes the files into a new temporary workspace and returns its root */
function workspace(files: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), 'nx-utils-plugin-'));

  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content));
  });

  return root;
}

/** Runs the plugin over every project.json of the workspace */
async function inferredTargets(files: Record<string, unknown>, options?: PublishPluginOptions) {
  const workspaceRoot = workspace(files);
  const context: CreateNodesContextV2 = { nxJsonConfiguration: {}, workspaceRoot };
  const projectFiles = Object.keys(files).filter(path => path.endsWith('project.json'));
  const results = await createNodesV2[1](projectFiles, options, context);

  return Object.fromEntries(
    results.flatMap(([, result]) => Object.entries(result.projects ?? {})).map(([root, project]) => [root, project.targets ?? {}]),
  );
}

const library = (tags: string[]) => ({
  name: 'dom-utils',
  tags,
  targets: { build: { options: { outputPath: 'dist/libs/dom-utils' } } },
});

describe('createNodesV2', () => {
  it('matches every project.json', () => {
    expect(createNodesV2[0]).toBe('**/project.json');
  });

  it('infers the publish chain of a tagged project with a package.json', async () => {
    const targets = await inferredTargets({
      'libs/dom-utils/project.json': library(['publish:npm']),
      'libs/dom-utils/package.json': { name: '@scope/dom-utils' },
      'libs/dom-utils/README.md': '# dom-utils',
      'libs/dom-utils/LICENSE': 'MIT',
    });

    expect(Object.keys(targets['libs/dom-utils'])).toEqual([
      'publish',
      'publish/prepare',
      'publish/prepare/copy',
      'publish/prepare/fill-package-json',
      'publish/verify-exports',
      'publish/verify-file-names',
      'publish/to-npm',
    ]);
    expect(targets['libs/dom-utils']['publish/prepare'].options.commands).toEqual([
      'nx run dom-utils:build',
      'nx run dom-utils:publish/prepare/copy',
      'nx run dom-utils:publish/prepare/fill-package-json --packageVersion=$PACKAGE_VERSION',
      'nx run dom-utils:publish/verify-exports',
      'nx run dom-utils:publish/verify-file-names',
    ]);
    expect(targets['libs/dom-utils']['publish/prepare/copy'].options).toEqual({
      input: ['libs/dom-utils/README.md', 'libs/dom-utils/LICENSE'],
      output: 'dist/libs/dom-utils',
    });
    expect(targets['libs/dom-utils']['publish/to-npm'].options).toEqual({
      command: 'npm publish --access public',
      cwd: 'dist/libs/dom-utils',
    });
  });

  it('copies only the license file that exists', async () => {
    const targets = await inferredTargets({
      'libs/dom-utils/project.json': library(['publish:npm']),
      'libs/dom-utils/package.json': {},
      'libs/dom-utils/LICENSE.md': 'MIT',
    });

    expect(targets['libs/dom-utils']['publish/prepare/copy'].options.input).toEqual(['libs/dom-utils/LICENSE.md']);
  });

  it('skips projects without the tag or without a package.json', async () => {
    const targets = await inferredTargets({
      'libs/untagged/project.json': { ...library([]), name: 'untagged' },
      'libs/untagged/package.json': {},
      'libs/unpackaged/project.json': { ...library(['publish:npm']), name: 'unpackaged' },
    });

    expect(targets).toEqual({});
  });

  it('falls back to dist/<root> when the build target has no outputPath', async () => {
    const targets = await inferredTargets({
      'libs/ng-pack/project.json': { name: 'ng-pack', tags: ['publish:npm'], targets: { build: { executor: '@nx/angular:package' } } },
      'libs/ng-pack/package.json': {},
    });

    expect(targets['libs/ng-pack']['publish/verify-file-names'].options).toEqual({ outputPath: 'dist/libs/ng-pack' });
  });

  it('takes the tag, build target and files from the options', async () => {
    const targets = await inferredTargets(
      {
        'packages/tool/project.json': { name: 'tool', tags: ['npm'], targets: { bundle: { options: { outputPath: 'out/tool' } } } },
        'packages/tool/package.json': {},
        'packages/tool/CHANGELOG.md': '# Changelog',
      },
      { tag: 'npm', buildTarget: 'bundle', files: ['CHANGELOG.md'] },
    );

    expect(targets['packages/tool']['publish/prepare'].options.commands[0]).toBe('nx run tool:bundle');
    expect(targets['packages/tool']['publish/prepare/copy'].options).toEqual({ input: ['packages/tool/CHANGELOG.md'], output: 'out/tool' });
  });
});
