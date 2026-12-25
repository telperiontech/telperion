import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from 'jose';
import { EMPTY, of } from 'rxjs';

import { OidcIdTokenVerifier, type OidcIdTokenVerifierOptions } from './oidc-id-token-verifier';
import { OidcRelyingParty } from './oidc-relying-party';

const ISSUER = 'https://id.example.com';
const CLIENT_ID = 'my-mobile-app';

describe('OidcIdTokenVerifier', () => {
  let keys: { privateKey: CryptoKey; jwk: Record<string, unknown> };
  let discovery: Record<string, unknown>;
  let nonces: Set<string>;
  let useNonce: jest.Mock<boolean, [string]>;
  const claims: JWTPayload = { iss: ISSUER, aud: CLIENT_ID, sub: 'u1', nonce: 'NONCE', email: 'ada@example.com', email_verified: true, name: 'Ada' };
  const inMinutes = (minutes: number): number => Math.floor(Date.now() / 1000) + minutes * 60;
  const sign = (payload: JWTPayload, header: { typ?: string } = {}, key = keys.privateKey): Promise<string> =>
    new SignJWT({ exp: inMinutes(5), ...payload }).setProtectedHeader({ alg: 'RS256', kid: 'k1', ...header }).sign(key);
  const fakeFetch = (async (input: string | URL | Request) =>
    new Map([
      [`${ISSUER}/.well-known/openid-configuration`, () => Response.json(discovery)],
      [`${ISSUER}/jwks`, () => Response.json({ keys: [keys.jwk] })],
    ]).get(new Request(input).url)?.() ?? new Response('not found', { status: 404 })) as typeof fetch;
  const verifier = (options: Partial<OidcIdTokenVerifierOptions> = {}): OidcIdTokenVerifier =>
    new OidcIdTokenVerifier({
      issuerUrl: ISSUER,
      clientId: CLIENT_ID,
      claims: { email: 'email', name: 'name', trustEmail: false },
      fetch: fakeFetch,
      ...options,
    });

  beforeAll(async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');

    keys = { privateKey, jwk: { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' } };
  });

  beforeEach(() => {
    // no authorization or token endpoint: verifying needs neither
    discovery = { issuer: ISSUER, jwks_uri: `${ISSUER}/jwks` };
    nonces = new Set(['NONCE']);
    useNonce = jest.fn((nonce: string) => nonces.delete(nonce));
  });

  it('should answer the identity of a valid token and use up its nonce', async () => {
    await expect(verifier().verify(await sign(claims), useNonce)).resolves.toEqual({
      issuer: ISSUER,
      subject: 'u1',
      email: 'ada@example.com',
      emailVerified: true,
      name: 'Ada',
      picture: null,
    });
    expect(useNonce).toHaveBeenCalledWith('NONCE');
  });

  it('should refuse the same token a second time', async () => {
    const token = await sign(claims);
    const instance = verifier();

    await instance.verify(token, useNonce);

    await expect(instance.verify(token, useNonce)).rejects.toThrow('Nonce unknown or already used');
  });

  it.each([
    ['another audience', { aud: 'other-app' }, {}, 'Invalid ID token'],
    ['another issuer', { iss: 'https://other.example.com' }, {}, 'Invalid ID token'],
    ['an expiry in the past', { exp: 1 }, {}, 'Invalid ID token'],
    ['no expiry', { exp: undefined }, {}, 'Invalid ID token'],
    ['no subject', { sub: undefined }, {}, 'without subject'],
    ['an empty subject', { sub: '' }, {}, 'without subject'],
    ['no nonce', { nonce: undefined }, {}, 'without nonce'],
    ['the type of an access token', {}, { typ: 'at+jwt' }, 'its type is at+jwt'],
    ['the full media type of an access token', {}, { typ: 'application/AT+JWT' }, 'its type is application/AT+JWT'],
  ])('should refuse a token with %s, without using up the nonce', async (_, changes, header, message) => {
    const verified = verifier().verify(await sign({ ...claims, ...changes }, header), useNonce);

    await expect(verified).rejects.toBeInstanceOf(OidcRelyingParty.Failure);
    await expect(verified).rejects.toThrow(message);
    expect(useNonce).not.toHaveBeenCalled();
  });

  it('should refuse a token signed with another key, or no token at all', async () => {
    const { privateKey } = await generateKeyPair('RS256');

    await expect(verifier().verify(await sign(claims, {}, privateKey), useNonce)).rejects.toThrow('Invalid ID token');
    await expect(verifier().verify('not a token', useNonce)).rejects.toBeInstanceOf(OidcIdTokenVerifier.Failure);
    expect(useNonce).not.toHaveBeenCalled();
  });

  it('should accept a token typed as a JWT', async () => {
    await expect(verifier().verify(await sign(claims, { typ: 'JWT' }), useNonce)).resolves.toMatchObject({ subject: 'u1' });
  });

  it('should take the nonce answer now, later or as a stream, and refuse without an answer', async () => {
    const token = await sign(claims);

    await expect(verifier().verify(token, () => Promise.resolve(true))).resolves.toMatchObject({ subject: 'u1' });
    await expect(verifier().verify(token, () => of(true))).resolves.toMatchObject({ subject: 'u1' });
    await expect(verifier().verify(token, () => Promise.resolve(false))).rejects.toBeInstanceOf(OidcIdTokenVerifier.Failure);
    await expect(verifier().verify(token, () => EMPTY)).rejects.toBeInstanceOf(OidcIdTokenVerifier.Failure);
  });

  it('should pass on an error of the nonce check as it is', async () => {
    const error = new Error('database down');

    await expect(verifier().verify(await sign(claims), () => Promise.reject(error))).rejects.toBe(error);
  });

  it('should fail as a Failure when the provider has no JWKS, unless the endpoints option names it', async () => {
    const token = await sign(claims);

    discovery = { issuer: ISSUER };

    await expect(verifier().verify(token, useNonce)).rejects.toThrow('incomplete: no jwks_uri');
    await expect(verifier({ endpoints: { jwks: `${ISSUER}/jwks` } }).verify(token, useNonce)).resolves.toMatchObject({ subject: 'u1' });
  });
});
