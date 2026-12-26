import { RegistryCredential } from './registry-credential';

const basic = (value: string) => `Basic ${Buffer.from(value).toString('base64')}`;

describe('RegistryCredential.of', () => {
  it.each([
    ['Bearer token', 'token'],
    ['bearer   token', 'token'],
    [basic('anyone:token'), 'token'],
    [basic('anyone:to:ken'), 'to:ken'],
    [basic('token:'), 'token'],
  ])('reads %s', (authorization, credential) => {
    expect(RegistryCredential.of(authorization)).toBe(credential);
  });

  it.each([undefined, '', 'Bearer', 'Digest token', basic(''), basic(':')])('finds nothing in %s', authorization => {
    expect(RegistryCredential.of(authorization)).toBeUndefined();
  });
});
