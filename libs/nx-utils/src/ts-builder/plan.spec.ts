import { deriveNestedGlobal, expandBundleSpecs } from './bundle-specs';
import type { ResolvedFormats } from './options';
import { planFormatTasks, type PlanContext } from './plan';

const ctx: PlanContext = { libName: 'lib', primaryEntryName: 'index', minify: { iife: true, umd: false } };
const none: ResolvedFormats = {
  esm: { perFile: false, flat: false },
  cjs: { perFile: false, flat: false },
  iife: {},
  umd: {},
  types: { dts: false, dcts: false },
};

describe('planFormatTasks', () => {
  it('plans nothing when every format is off', () => {
    expect(planFormatTasks(none, ctx)).toEqual([]);
  });

  it('plans every format in a fixed order', () => {
    const tasks = planFormatTasks(
      {
        esm: { perFile: true, flat: true },
        cjs: { perFile: true, flat: true },
        iife: { name: 'Lib' },
        umd: { name: 'Lib' },
        types: { dts: true, dcts: true },
      },
      ctx,
    );

    expect(tasks.map((t) => t.label)).toEqual([
      'esm (per-file)',
      'esm (flat)',
      'cjs (per-file)',
      'cjs (flat)',
      'iife (index)',
      'umd (index)',
      'd.ts',
      'd.cts',
    ]);
  });

  it('gives each iife/umd task its bundle, with the format default minify', () => {
    const tasks = planFormatTasks({ ...none, iife: { name: 'Lib' }, umd: { name: 'Lib' } }, ctx);

    expect(tasks.map((t) => [t.kind, t.bundle?.minify])).toEqual([
      ['iife', true],
      ['umd', false],
    ]);
  });

  it('expands multi-entry bundles into one task each', () => {
    const tasks = planFormatTasks({ ...none, iife: { name: 'Lib', entries: { 'icon/index': {}, router: {} } } }, ctx);

    expect(tasks.map((t) => t.bundle?.name)).toEqual(['Lib', 'Lib.Icon', 'Lib.Router']);
  });
});

describe('deriveNestedGlobal', () => {
  it.each([
    ['icon', 'Root.Icon'],
    ['drag-drop/index', 'Root.DragDrop'],
    ['code/cdn', 'Root.CodeCdn'],
    ['snake_case', 'Root.SnakeCase'],
    ['index', 'Root.Index'],
  ])('%s → %s', (entry, expected) => {
    expect(deriveNestedGlobal('Root', entry)).toBe(expected);
  });

  it('is the root name when nothing is left', () => {
    expect(deriveNestedGlobal('Root', '/index')).toBe('Root');
  });
});

describe('expandBundleSpecs', () => {
  const specCtx = { libName: 'lib', primaryEntryName: 'index', defaultMinify: true };

  it('emits nothing without a name or entries', () => {
    expect(expandBundleSpecs({}, specCtx)).toEqual([]);
  });

  it('emits the root bundle from the top-level options', () => {
    expect(expandBundleSpecs({ name: 'Lib', globals: { lit: 'Lit' }, minify: false }, specCtx)).toEqual([
      { entryName: 'index', name: 'Lib', fileName: 'lib', minify: false, globals: { lit: 'Lit' } },
    ]);
  });

  it('lets entries inherit root settings and override them', () => {
    const specs = expandBundleSpecs(
      {
        name: 'Lib',
        fileName: 'all',
        globals: { lit: 'Lit' },
        entries: { a: {}, b: { name: 'B', fileName: 'bee', minify: false, globals: {} } },
      },
      specCtx,
    );

    expect(specs).toEqual([
      { entryName: 'index', name: 'Lib', fileName: 'all', minify: true, globals: { lit: 'Lit' } },
      { entryName: 'a', name: 'Lib.A', fileName: 'a', minify: true, globals: { lit: 'Lit' } },
      { entryName: 'b', name: 'B', fileName: 'bee', minify: false, globals: {} },
    ]);
  });

  it('does not emit the primary entry twice', () => {
    expect(expandBundleSpecs({ name: 'Lib', entries: { index: {} } }, specCtx)).toHaveLength(1);
  });

  it('emits named entries without a root bundle', () => {
    expect(expandBundleSpecs({ entries: { a: { name: 'A' } } }, specCtx).map((s) => s.name)).toEqual(['A']);
  });

  it('fails for an entry without any name', () => {
    expect(() => expandBundleSpecs({ entries: { a: {} } }, specCtx)).toThrow(/'a' has no name/);
  });

  it('fails when two bundles write the same file', () => {
    expect(() => expandBundleSpecs({ name: 'Lib', entries: { a: { fileName: 'lib' } } }, specCtx)).toThrow(
      /'index' and 'a' both resolve to 'lib.js'/,
    );
  });
});
