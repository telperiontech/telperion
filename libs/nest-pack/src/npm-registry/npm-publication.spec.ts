import { createHash } from 'node:crypto';

import { NpmPublication } from './npm-publication';

const tarball = Buffer.from('the tarball');
const sha512 = `sha512-${createHash('sha512').update(tarball).digest('base64')}`;
const publishedAt = new Date('2026-12-21T10:00:00Z');
/** A valid body of `npm publish`, with changes */
const body = (changes: Record<string, unknown> = {}, manifest: Record<string, unknown> = {}, attachment: Record<string, unknown> = {}) => ({
  _id: '@acme/sdk',
  name: '@acme/sdk',
  'dist-tags': { latest: '1.2.3' },
  versions: { '1.2.3': { name: '@acme/sdk', version: '1.2.3', main: 'index.js', dist: { integrity: sha512, tarball: 'http://elsewhere/' }, ...manifest } },
  _attachments: { 'sdk-1.2.3.tgz': { data: tarball.toString('base64'), length: tarball.length, ...attachment } },
  ...changes,
});

describe('NpmPublication', () => {
  it('reads the version, its tarball and dist-tags, without the manifest dist', () => {
    const publication = NpmPublication.parse('@acme/sdk', body(), publishedAt);

    expect(publication.version).toEqual({
      name: '@acme/sdk',
      version: '1.2.3',
      manifest: { name: '@acme/sdk', version: '1.2.3', main: 'index.js' },
      shasum: createHash('sha1').update(tarball).digest('hex'),
      integrity: sha512,
      size: tarball.length,
      storageKey: 'npm/@acme/sdk/sdk-1.2.3.tgz',
      publishedAt,
    });
    expect(publication.tarball).toEqual(tarball);
    expect(publication.tags).toEqual(['latest']);
  });

  it('tags latest when the body names no dist-tag', () => {
    expect(NpmPublication.parse('@acme/sdk', body({ 'dist-tags': undefined }), publishedAt).tags).toEqual(['latest']);
  });

  it('accepts an integrity of several hashes when the sha512 one matches', () => {
    expect(() => NpmPublication.parse('@acme/sdk', body({}, { dist: { integrity: `sha1-abc ${sha512}` } }), publishedAt)).not.toThrow();
  });

  it.each([
    ['a body that is not an object', [], 'Expected a JSON object'],
    ['another name', body({ name: '@acme/other' }), 'Package name does not match the URL (@acme/sdk)'],
    ['another _id', body({ _id: '@acme/other' }), 'Package name does not match the URL (@acme/sdk)'],
    ['two versions', body({ versions: { '1.0.0': {}, '2.0.0': {} } }), 'Exactly one version must be published per request'],
    ['an invalid version', body({ versions: { '01.0.0': { name: '@acme/sdk', version: '01.0.0' } } }), "'01.0.0' is not a valid semver version"],
    ['a manifest of another version', body({}, { version: '9.9.9' }), 'The version manifest does not match the package name and version'],
    ['no tarball', body({ _attachments: {} }), 'Exactly one tarball must be attached'],
    ['a tarball without data', body({}, {}, { data: '' }), 'The attachment has no data'],
    ['a tarball of another length', body({}, {}, { length: 1 }), 'The attachment length does not match its data'],
    ['another shasum', body({}, { dist: { shasum: 'abc' } }), 'Tarball does not match dist.shasum'],
    ['another integrity', body({}, { dist: { integrity: 'sha512-abc' } }), 'Tarball does not match dist.integrity'],
    ['an invalid dist-tag', body({ 'dist-tags': { '1.0.0': '1.2.3' } }), "'1.0.0' is not a valid dist-tag"],
    ['a dist-tag of another version', body({ 'dist-tags': { next: '2.0.0' } }), "dist-tag 'next' must point at 1.2.3"],
  ])('refuses %s with 400', (_case, value, message) => {
    expect(() => NpmPublication.parse('@acme/sdk', value, publishedAt)).toThrow(expect.objectContaining({ status: 400, message }));
  });
});
