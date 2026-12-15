import { findEsmSubpathImports, resolvesUnderEsm, splitBareSpecifier } from './esm-subpaths';

describe('findEsmSubpathImports', () => {
  it('finds bare subpath imports in ESM syntax, once each', () => {
    const code = [
      `import { PARAMTYPES_METADATA } from '@nestjs/common/constants';`,
      `export * from "rxjs/operators";`,
      `import 'reflect-metadata/Reflect.js';`,
      `const m = await import('lodash/fp');`,
      `import { X } from '@nestjs/common/constants';`,
    ].join('\n');

    expect(findEsmSubpathImports(code)).toEqual(['@nestjs/common/constants', 'rxjs/operators', 'reflect-metadata/Reflect.js', 'lodash/fp']);
  });

  it('ignores package roots, relative paths, builtins and require', () => {
    const code = [
      `import { Inject } from '@nestjs/common';`,
      `import { x } from './internal/x.js';`,
      `import { y } from '../y.js';`,
      `import { readFile } from 'node:fs/promises';`,
      `import { stat } from 'fs/promises';`,
      `const c = require('@nestjs/common/constants');`,
    ].join('\n');

    expect(findEsmSubpathImports(code)).toEqual([]);
  });
});

describe('splitBareSpecifier', () => {
  it('splits scoped and unscoped specifiers', () => {
    expect(splitBareSpecifier('@nestjs/common/constants')).toEqual({ packageName: '@nestjs/common', subpath: './constants' });
    expect(splitBareSpecifier('rxjs/internal/operators')).toEqual({ packageName: 'rxjs', subpath: './internal/operators' });
  });
});

describe('resolvesUnderEsm', () => {
  it('needs the file extension in packages without an exports map', () => {
    expect(resolvesUnderEsm({}, './constants')).toBe(false);
    expect(resolvesUnderEsm({}, './constants.js')).toBe(true);
    expect(resolvesUnderEsm({}, './data.json')).toBe(true);
  });

  it('needs an exports key or pattern in packages with an exports map', () => {
    const pkg = { exports: { '.': './index.js', './operators': './operators/index.js', './lib/*': './dist/lib/*' } };

    expect(resolvesUnderEsm(pkg, './operators')).toBe(true);
    expect(resolvesUnderEsm(pkg, './lib/a/b.js')).toBe(true);
    expect(resolvesUnderEsm(pkg, './internal/x.js')).toBe(false);
    expect(resolvesUnderEsm({ exports: './index.js' }, './a')).toBe(false);
    expect(resolvesUnderEsm({ exports: { import: './index.mjs', require: './index.cjs' } }, './a')).toBe(false);
  });

  it('needs the file extension for subpaths only a pattern matches, which older versions may not have', () => {
    const nestCommon12 = { exports: { '.': './index.js', './*.js': './*.js', './*': './*.js' } };

    expect(resolvesUnderEsm(nestCommon12, './constants')).toBe(false);
    expect(resolvesUnderEsm(nestCommon12, './constants.js')).toBe(true);
  });
});
