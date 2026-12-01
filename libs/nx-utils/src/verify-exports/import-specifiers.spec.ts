import { findSubpathImports, splitSpecifier } from './import-specifiers';

describe('findSubpathImports', () => {
  it('finds subpath imports in every module syntax, once each', () => {
    const code = [
      `import { FifoPromise } from '@telperion/ts-utils/fifo-promise';`,
      `export * from "@telperion/js-utils/array/compact";`,
      `import '@telperion/elements/icon';`,
      `const m = await import('@telperion/rx-utils/operators');`,
      `const c = require("@telperion/js-utils/array/compact");`,
    ].join('\n');

    expect(findSubpathImports(code, '@telperion')).toEqual([
      '@telperion/ts-utils/fifo-promise',
      '@telperion/js-utils/array/compact',
      '@telperion/elements/icon',
      '@telperion/rx-utils/operators',
    ]);
  });

  it('ignores root imports, other scopes and bare mentions', () => {
    const code = [
      `import { x } from '@telperion/js-utils';`,
      `import { y } from '@other/pkg/sub';`,
      '// see `@telperion/rx-utils/static/async-iterator`',
    ].join('\n');

    expect(findSubpathImports(code, '@telperion')).toEqual([]);
  });
});

describe('splitSpecifier', () => {
  it('splits the package name from the export key', () => {
    expect(splitSpecifier('@telperion/js-utils/array/compact')).toEqual({
      packageName: '@telperion/js-utils',
      subpath: './array/compact',
    });
  });
});
