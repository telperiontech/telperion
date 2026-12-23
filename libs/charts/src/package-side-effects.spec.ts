import { readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';

import { build, type Plugin } from 'esbuild';

/**
 * esbuild (Angular's application builder) skips a bare `import '@telperion/charts/line'` entirely when the
 * published `sideEffects` marks that entry point side-effect free: it never reaches `line-element`, so
 * `<tpc-line>` is never defined. These specs bundle each entry point the way an app imports it, with the
 * `sideEffects` patterns that are published, and check which elements end up defined.
 */
describe('published sideEffects', () => {
  const libRoot = join(__dirname, '..');
  const project = JSON.parse(readFileSync(join(libRoot, 'project.json'), 'utf8'));
  const sideEffects: string[] = project.targets['publish/prepare/fill-package-json'].options.sideEffects;
  /** Build entries (`line/index` → `src/line/index.ts`), keyed by the package subpath they are published at (`./line`). */
  const entries = new Map(
    Object.entries(project.targets.build.options.entry as Record<string, string>).map(([output, source]) => [
      `./${output}`.replace(/\/index$/, ''),
      join(libRoot, source),
    ]),
  );
  /** esbuild/webpack semantics: a pattern without a `/` matches the file name in any folder. */
  const isListed = (output: string) =>
    sideEffects.some(pattern =>
      posix.matchesGlob(output, pattern.includes('/') ? pattern.replace(/^\.\//, '') : `**/${pattern}`),
    );
  /** Resolves `@telperion/charts[/x]` to the sources and gives every module the flag its published output gets. */
  const publishedPackage = (extension: string): Plugin => ({
    name: 'published-package',
    setup(bundle) {
      /** A source module, flagged as its published output (`src/line/index.ts` → `line/index.js`) is. */
      const flagged = (source: string) => ({
        path: source,
        sideEffects: isListed(relative(__dirname, source).replace(/\\/g, '/').replace(/\.ts$/, `.${extension}`)),
      });
      bundle.onResolve({ filter: /^@telperion\/charts(\/|$)/ }, ({ path }) =>
        flagged(entries.get(`.${path.slice('@telperion/charts'.length)}`) ?? ''),
      );
      bundle.onResolve({ filter: /^[^./]/ }, () => ({ external: true }));
      bundle.onResolve({ filter: /^\./ }, async ({ path, resolveDir, kind, pluginData }) => {
        if (pluginData === 'resolved') return undefined;

        return flagged((await bundle.resolve(path, { resolveDir, kind, pluginData: 'resolved' })).path);
      });
    },
  });
  /** The bundle of an app whose only code is `import '@telperion/charts/line'` (subpath `./line`). */
  const bundleBareImport = async (subpath: string, extension: string) => {
    const result = await build({
      stdin: { contents: `import '${posix.join('@telperion/charts', subpath)}';`, resolveDir: __dirname },
      bundle: true,
      write: false,
      format: 'esm',
      logLevel: 'silent',
      plugins: [publishedPackage(extension)],
    });

    return result.outputFiles[0].text;
  };
  const definedElements = (code: string) =>
    [...code.matchAll(/define\("(tpc-[a-z-]+)"/g)].map(([, name]) => name).sort();
  const extensions = ['js', 'cjs'];
  const defining = [
    ['./columns', ['tpc-category', 'tpc-columns', 'tpc-series']],
    ['./bars', ['tpc-bars', 'tpc-category', 'tpc-series']],
    ['./line', ['tpc-category', 'tpc-line', 'tpc-series']],
    ['./area', ['tpc-area', 'tpc-category', 'tpc-series']],
    ['./sparkline', ['tpc-sparkline']],
    ['./meter', ['tpc-meter']],
    [
      '.',
      ['tpc-area', 'tpc-bars', 'tpc-category', 'tpc-columns', 'tpc-line', 'tpc-meter', 'tpc-series', 'tpc-sparkline'],
    ],
  ] as const;

  describe.each(extensions)('.%s outputs', extension => {
    it.each(defining)("a bare import of the '%s' entry point defines its elements", async (subpath, elements) => {
      expect(definedElements(await bundleBareImport(subpath, extension))).toEqual(elements);
    });

    it.each(['./colors', './scene'])("the '%s' entry point stays side-effect free", async subpath => {
      expect((await bundleBareImport(subpath, extension)).trim()).toBe('');
    });
  });
});
