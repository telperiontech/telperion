import { declaredEntries, normalizePopulateExports } from './populate-exports';
import { applyTemplate, expandEntryPath, templateExports } from './template-exports';

describe('template exports', () => {
  it('fills a template and normalizes the path', () => {
    expect(applyTemplate('<path>.js', 'a/b')).toBe('./a/b.js');
    expect(applyTemplate('iife/<path>.js', './x')).toBe('./iife/x.js');
  });

  it('expands a barrel folder entry', () => {
    expect(expandEntryPath('foo/', 'index')).toBe('foo/index');
    expect(expandEntryPath('foo', 'index')).toBe('foo');
  });

  it('builds . and the declared subpaths with conditions in spec order', () => {
    const exports = templateExports(['a', 'b/'], { exports: ['default', 'require', 'types', 'import'] }, 'lib');

    expect(Object.keys(exports)).toEqual(['.', './a', './b']);
    expect(exports['./b']).toEqual({
      types: { import: './b/index.d.ts', require: './b/index.d.cts' },
      import: './b/index.js',
      require: './b/index.cjs',
      default: './b/index.js',
    });
  });

  it('writes a plain types path without dcts', () => {
    expect(templateExports([], { exports: ['types'], dcts: false }, 'lib')['.']).toEqual({ types: './index.d.ts' });
  });

  it('points the root import at the flat bundle with useFesm', () => {
    const exports = templateExports(['a'], { exports: ['import'], useFesm: true }, 'lib') as Record<
      string,
      Record<string, string>
    >;

    expect(exports['.'].import).toBe('./fesm/lib.mjs');
    expect(exports['./a'].import).toBe('./a.js');
  });

  it('applies custom templates', () => {
    expect(templateExports([], { exports: ['script'], templates: { script: 'umd/<path>.js' } }, 'lib')['.']).toEqual({
      script: './umd/index.js',
    });
  });
});

describe('populateExports options', () => {
  it.each([
    [undefined, {}],
    ['auto', {}],
    [{ source: 'manifest' }, { source: 'manifest' }],
    [false, null],
    ['skip', null],
  ] as const)('normalizes %j', (input, expected) => {
    expect(normalizePopulateExports(input)).toEqual(expected);
  });

  it('declares entries from the option, else the template property', () => {
    expect(declaredEntries({ entries: ['a'] }, { _exports: ['b'] })).toEqual(['a']);
    expect(declaredEntries({}, { _exports: ['b'] })).toEqual(['b']);
    expect(declaredEntries({ entriesTemplateProperty: 'subpaths' }, { subpaths: ['c'] })).toEqual(['c']);
    expect(declaredEntries(null, { _exports: ['b'] })).toEqual([]);
  });
});
