import { mockLookup } from './dns.mock';
import { NonPublicAddressError } from './non-public-address-error';
import { resolvePublic } from './resolve-public';

jest.mock('node:dns/promises');

describe('resolvePublic', () => {
  const lookup = mockLookup({
    'idp.example.com': ['93.184.215.14', '2606:2800:21f:cb07:6820:80da:af6b:8b2c'],
    'v6.example.com': ['2606:2800:21f:cb07:6820:80da:af6b:8b2c'],
    'internal.example.com': ['10.0.0.5'],
    'mixed.example.com': ['93.184.215.14', '127.0.0.1'],
    'metadata.example.com': ['169.254.169.254'],
  });

  afterEach(() => lookup.mockClear());

  it('resolves to the first address when every address is public', async () => {
    await expect(resolvePublic('idp.example.com')).resolves.toBe('93.184.215.14');
    await expect(resolvePublic('v6.example.com')).resolves.toBe('2606:2800:21f:cb07:6820:80da:af6b:8b2c');
  });

  it('asks for every address in the resolver order', async () => {
    await resolvePublic('idp.example.com');

    expect(lookup).toHaveBeenCalledWith('idp.example.com', { all: true, verbatim: true });
  });

  it('resolves a public IP literal to itself, also in URL brackets', async () => {
    await expect(resolvePublic('8.8.8.8')).resolves.toBe('8.8.8.8');
    await expect(resolvePublic('[2606:4700:4700::1111]')).resolves.toBe('2606:4700:4700::1111');
    expect(lookup).toHaveBeenLastCalledWith('2606:4700:4700::1111', expect.anything());
  });

  it.each(['internal.example.com', 'mixed.example.com', 'metadata.example.com', '127.0.0.1', '[::1]', '[::ffff:127.0.0.1]'])(
    'refuses %s, which resolves to a non-public address',
    async (host) => {
      await expect(resolvePublic(host)).rejects.toThrow(NonPublicAddressError);
    },
  );

  it('refuses a host that does not resolve', async () => {
    await expect(resolvePublic('missing.example.com')).rejects.toEqual(
      expect.objectContaining({ name: 'NonPublicAddressError', host: 'missing.example.com', addresses: [] }),
    );
  });

  it('tells the host and its addresses', async () => {
    const error = await resolvePublic('mixed.example.com').catch((caught: NonPublicAddressError) => caught);

    expect(error).toBeInstanceOf(NonPublicAddressError);
    expect(error).toMatchObject({ host: 'mixed.example.com', addresses: ['93.184.215.14', '127.0.0.1'] });
    expect(String(error)).toBe('NonPublicAddressError: mixed.example.com does not resolve to public addresses only');
  });
});
