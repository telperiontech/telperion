import {
  collectExportTargets,
  exportSubpath,
  findMissingExportTargets,
  findUndeclaredSubpaths,
} from './export-coverage';

const entry = (path: string) => ({
  types: { import: `./${path}.d.ts`, require: `./${path}.d.cts` },
  import: `./${path}.js`,
  require: `./${path}.cjs`,
  default: `./${path}.js`,
});

describe('exportSubpath', () => {
  it.each([
    ['', '.'],
    ['.', '.'],
    ['foo', './foo'],
    ['foo/', './foo'],
    ['foo/bar', './foo/bar'],
  ])('%j → %j', (input, expected) => expect(exportSubpath(input)).toBe(expected));
});

describe('findUndeclaredSubpaths', () => {
  it('passes when every declared entry is exported', () => {
    expect(findUndeclaredSubpaths(['a', 'b/'], { '.': entry('index'), './a': entry('a'), './b': entry('b/index') })).toEqual([]);
  });

  it('reports declared entries missing from exports', () => {
    expect(findUndeclaredSubpaths(['fifo-promise'], { '.': entry('index') })).toEqual([
      'exports has no "./fifo-promise" entry although it is declared',
    ]);
  });
});

describe('collectExportTargets', () => {
  it('collects nested targets once, skipping wildcards and package.json', () => {
    expect(
      collectExportTargets({
        '.': entry('index'),
        './alias': entry('index'),
        './css/*': './css/*.css',
        './package.json': './package.json',
      }),
    ).toEqual(['index.d.ts', 'index.d.cts', 'index.js', 'index.cjs']);
  });
});

describe('findMissingExportTargets', () => {
  it('reports targets that are not in the output folder', () => {
    const existing = new Set(['index.d.ts', 'index.d.cts', 'index.js']);
    expect(findMissingExportTargets({ '.': entry('index') }, existing)).toEqual([
      'exports points at "./index.cjs", which is not in the output folder',
    ]);
  });
});
