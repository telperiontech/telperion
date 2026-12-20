import { NpmNames } from './npm-names';

describe('NpmNames', () => {
  const names = new NpmNames(['@acme', '@acme.labs']);

  it('accepts packages of its scopes only', () => {
    expect(['@acme/sdk', '@acme/sdk-react.v2', '@acme.labs/x'].map(name => names.accepts(name))).toEqual([true, true, true]);
    expect(['@acmeXlabs/x', '@other/sdk', 'sdk', '@acme/', '@acme/Sdk', '@acme/sdk/x'].map(name => names.accepts(name))).toEqual([false, false, false, false, false, false]);
  });

  it('refuses no or invalid scopes', () => {
    expect(() => new NpmNames([])).toThrow();
    expect(() => new NpmNames(['acme'])).toThrow();
    expect(() => new NpmNames(['@Acme'])).toThrow();
  });

  it('checks semver versions and dist-tags', () => {
    expect(['1.0.0', '1.0.0-beta.1', '1.0.0+build.5'].every(NpmNames.isVersion)).toBe(true);
    expect(['1.0', '01.0.0', 'v1.0.0', `1.0.0-${'a'.repeat(260)}`].some(NpmNames.isVersion)).toBe(false);
    expect(['latest', 'next', 'beta-2'].every(NpmNames.isDistTag)).toBe(true);
    expect(['1.0.0', '2x', '', 'a'.repeat(65)].some(NpmNames.isDistTag)).toBe(false);
  });

  it('names tarballs and reads their versions', () => {
    expect(NpmNames.tarball('@acme/sdk', '1.2.3')).toBe('sdk-1.2.3.tgz');
    expect(NpmNames.versionOf('@acme/sdk', 'sdk-1.2.3-beta.1.tgz')).toBe('1.2.3-beta.1');
    expect(NpmNames.versionOf('@acme/sdk', 'cli-1.2.3.tgz')).toBeUndefined();
    expect(NpmNames.versionOf('@acme/sdk', 'sdk-1.2.3.zip')).toBeUndefined();
    expect(NpmNames.versionOf('@acme/sdk', 'sdk-latest.tgz')).toBeUndefined();
  });
});
