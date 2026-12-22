const EXECUTOR = '@telperion/nx-utils';
const json = (value: unknown) => JSON.stringify(value, null, 2);
/** A publishable library: tagged for the publish plugin, built with `ts-builder`, everything else inferred */
const library = (name: string, sources: Record<string, string>) => ({
  [`libs/${name}/project.json`]: json({
    name,
    root: `libs/${name}`,
    tags: ['publish:npm'],
    targets: {
      build: {
        executor: `${EXECUTOR}:ts-builder`,
        options: { tsConfigPath: `libs/${name}/tsconfig.lib.json`, outputPath: `dist/libs/${name}` },
      },
    },
  }),
  [`libs/${name}/tsconfig.lib.json`]: json({ extends: '../../tsconfig.base.json', include: ['src/**/*.ts'] }),
  [`libs/${name}/README.md`]: `# ${name}\n`,
  ...Object.fromEntries(Object.entries(sources).map(([file, code]) => [`libs/${name}/src/${file}`, code])),
});

/**
 * The workspace of somebody else: its own npm scope, the plugin registered in nx.json, two published
 * libraries where one imports a subpath of the other, a broken one, and a project with the small executors.
 */
export const workspaceFiles = (nxVersion: string, tarball: string): Record<string, string> => ({
  'package.json': json({
    name: 'acme',
    private: true,
    license: 'MIT',
    devDependencies: { nx: nxVersion, typescript: '~5.9.2', [EXECUTOR]: `file:${tarball}` },
  }),
  'nx.json': json({ plugins: [EXECUTOR], analytics: false, neverConnectToCloud: true }),
  'tsconfig.base.json': json({
    compilerOptions: {
      target: 'es2022',
      module: 'esnext',
      moduleResolution: 'bundler',
      lib: ['es2022'],
      strict: true,
      skipLibCheck: true,
      types: [],
      baseUrl: '.',
      paths: {
        '@acme/core': ['libs/core/src/index.ts'],
        '@acme/core/*': ['libs/core/src/*'],
      },
    },
  }),

  ...library('core', {
    'index.ts': `export * from './array';\n`,
    'array.ts': `export const last = <T>(items: readonly T[]): T | undefined => items[items.length - 1];\n`,
  }),
  'libs/core/package.json': json({ name: '@acme/core', version: '0.0.0' }),

  ...library('kit', {
    'index.ts': `import { last } from '@acme/core/array';\n\nexport const newest = (versions: readonly string[]) => last(versions);\n`,
  }),
  'libs/kit/package.json': json({ name: '@acme/kit', version: '0.0.0', dependencies: { '@acme/core': '^1.0.0' } }),

  // A built package that imports a subpath @acme/core does not export
  'libs/broken/project.json': json({
    name: 'broken',
    targets: { verify: { executor: `${EXECUTOR}:verify-exports`, options: { outputPath: 'libs/broken/built' } } },
  }),
  'libs/broken/package.json': json({ name: '@acme/broken' }),
  'libs/broken/built/index.js': `import '@acme/core/missing';\n`,

  'tools/project.json': json({
    name: 'tools',
    targets: {
      copy: {
        executor: `${EXECUTOR}:copy`,
        options: { input: [{ path: 'tools/config.txt', replace: { VERSION: '1.0.0' } }], output: 'out' },
      },
      parallel: {
        executor: `${EXECUTOR}:run-parallel`,
        options: { commands: ['node -p "\'first <<name>>\'"', 'node -p "\'second <<name>>\'"'], aliases: { name: 'acme' } },
      },
      platform: {
        executor: `${EXECUTOR}:platform-runner`,
        options: { script: 'node -p "\'on <<os>>\'"', default: { os: 'any' } },
      },
      each: {
        executor: `${EXECUTOR}:run-for-each`,
        options: { command: 'node -p "\'item <item>\'"', items: ['one', 'two'] },
      },
      budget: {
        executor: `${EXECUTOR}:gzip-budget`,
        options: { outputPath: 'tools/site', maximumError: '1kB' },
      },
    },
  }),
  'tools/config.txt': 'version=VERSION\n',
  'tools/site/index.html': '<script src="main.js"></script>\n',
  'tools/site/main.js': 'console.log("acme");\n',
});
