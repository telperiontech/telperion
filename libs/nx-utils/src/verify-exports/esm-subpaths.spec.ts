import { resolvesUnderEsm } from './esm-subpaths';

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
