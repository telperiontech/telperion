import type { TargetConfiguration } from '@nx/devkit';

/**
 * What a published library's publish targets are derived from
 */
export interface PublishedPackage {
  /** Nx project name, e.g. `dom-utils` */
  readonly name: string;
  /** Folder the package is published from: the build target's `outputPath`, e.g. `dist/libs/dom-utils` */
  readonly outputPath: string;
  /** Workspace-relative files copied next to the build output, e.g. the README and LICENSE */
  readonly files: readonly string[];
}

/**
 * The standard publish chain of a library:
 *
 * - `publish`: `publish/prepare`, then `publish/to-npm`
 * - `publish/prepare`: build, copy the files, fill `package.json` with `$PACKAGE_VERSION`, verify the exports and file names
 * - `publish/to-npm`: `npm publish --access public` in the output folder
 *
 * A project's project.json targets are merged over these, so it only states what differs.
 */
export function publishTargets({ name, outputPath, files }: PublishedPackage, buildTarget: string): Record<string, TargetConfiguration> {
  const run = (target: string) => `nx run ${name}:${target}`;

  return {
    publish: {
      executor: 'nx:run-commands',
      options: {
        commands: [run('publish/prepare'), run('publish/to-npm')],
        parallel: false,
      },
    },
    'publish/prepare': {
      executor: 'nx:run-commands',
      options: {
        commands: [
          run(buildTarget),
          run('publish/prepare/copy'),
          `${run('publish/prepare/fill-package-json')} --packageVersion=$PACKAGE_VERSION`,
          run('publish/verify-exports'),
          run('publish/verify-file-names'),
        ],
        parallel: false,
      },
    },
    'publish/prepare/copy': {
      executor: '@telperion/nx-utils:copy',
      options: { input: [...files], output: outputPath },
    },
    'publish/prepare/fill-package-json': {
      executor: '@telperion/nx-utils:fill-package-json',
      options: { outputPath, populateExports: {} },
    },
    'publish/verify-exports': {
      executor: '@telperion/nx-utils:verify-exports',
      options: { outputPath },
    },
    'publish/verify-file-names': {
      executor: '@telperion/nx-utils:verify-file-names',
      options: { outputPath },
    },
    'publish/to-npm': {
      executor: 'nx:run-commands',
      options: { command: 'npm publish --access public', cwd: outputPath },
    },
  };
}
