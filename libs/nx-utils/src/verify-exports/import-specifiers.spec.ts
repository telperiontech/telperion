import { findEsmSubpathImports, findSubpathImports, scopeOf, splitBareSpecifier } from './import-specifiers';

describe('findSubpathImports', () => {
  it('finds subpath imports of every package in every module syntax, once each', () => {
    const code = [
      `import { FifoPromise } from '@acme/ts-utils/fifo-promise';`,
      `export * from "@acme/js-utils/array/compact";`,
      `import 'elements/icon';`,
      `const m = await import('@acme/rx-utils/operators');`,
      `const c = require("@acme/js-utils/array/compact");`,
      `const d = require('lodash/fp');`,
    ].join('\n');

    expect(findSubpathImports(code)).toEqual([
      '@acme/ts-utils/fifo-promise',
      '@acme/js-utils/array/compact',
      'elements/icon',
      '@acme/rx-utils/operators',
      'lodash/fp',
    ]);
  });

  it('ignores root imports, relative paths, builtins and bare mentions', () => {
    const code = [
      `import { x } from '@acme/js-utils';`,
      `const y = require('./y/z');`,
      `const { stat } = require('fs/promises');`,
      '// see `@acme/rx-utils/static/async-iterator`',
    ].join('\n');

    expect(findSubpathImports(code)).toEqual([]);
  });
});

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

describe('scopeOf', () => {
  it('takes the scope of a scoped name and nothing from an unscoped or missing one', () => {
    expect(['@acme/core', 'core', undefined].map(scopeOf)).toEqual(['@acme', undefined, undefined]);
  });
});
