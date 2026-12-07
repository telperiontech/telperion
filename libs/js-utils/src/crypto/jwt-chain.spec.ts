import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { JwtChain } from './jwt-chain';

interface State extends JwtChain.Signer {
  readonly claims: readonly Readonly<Record<string, unknown>>[];
}

describe('JwtChain', () => {
  const base64Url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const keyPair = (kid?: string) => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const { x } = publicKey.export({ format: 'jwk' });

    return { privateKey, signer: { key: Buffer.from(String(x), 'base64url').toString('base64'), kid } };
  };
  const jwt = (privateKey: KeyObject, claims: Record<string, unknown>, header: Record<string, unknown> = {}) => {
    const input = `${base64Url({ alg: 'EdDSA', typ: 'JWT', ...header })}.${base64Url(claims)}`;

    return `${input}.${sign(null, Buffer.from(input), privateKey).toString('base64url')}`;
  };
  /** Each link hands on the key in its `key` claim (and `next` as the kid) and records its claims */
  const step = (signer: State, link: JwtChain.Link): State => ({
    key: String(link.claims['key'] ?? signer.key),
    kid: link.claims['next'] as string | undefined,
    claims: [...signer.claims, link.claims],
  });
  const root = keyPair('root');
  const intermediate = keyPair('mid');
  const seed: State = { ...root.signer, claims: [] };
  const validChain = [
    jwt(root.privateKey, { key: intermediate.signer.key, next: 'mid', n: 0 }, { kid: 'root' }),
    jwt(intermediate.privateKey, { n: 1 }, { kid: 'mid' }),
  ];
  let jwtChain: JwtChain;
  let verify: jest.SpyInstance;

  beforeEach(() => {
    jwtChain = new JwtChain();
    verify = jest.spyOn(globalThis.crypto.subtle, 'verify');
  });

  afterEach(() => verify.mockRestore());

  const rejection = (promise: Promise<unknown>) =>
    promise.then(
      () => Promise.reject(new Error('expected a rejection')),
      (error: unknown) => error as JwtChain.Error,
    );

  it('should fold over a valid chain, passing positions to step', async () => {
    const positions: JwtChain.Position[] = [];
    const result = await jwtChain.fold(validChain, seed, (signer, link, position) => {
      positions.push(position);

      return step(signer, link);
    });

    expect(result.claims.map((claims) => claims['n'])).toEqual([0, 1]);
    expect(positions).toEqual([
      { index: 0, last: false },
      { index: 1, last: true },
    ]);
  });

  it('should resolve with the seed for an empty chain', async () => {
    await expect(jwtChain.fold([], seed, step)).resolves.toBe(seed);
  });

  it('should accept an async step', async () => {
    const result = await jwtChain.fold(validChain, seed, async (signer, link) => step(signer, link));

    expect(result.claims).toHaveLength(2);
  });

  it('should accept links without a kid, and any kid when the signer has none', async () => {
    const anyKid = keyPair();
    const result = await jwtChain.fold<State>(
      [jwt(anyKid.privateKey, { n: 0 }), jwt(anyKid.privateKey, { n: 1 }, { kid: 'whatever' })],
      { ...anyKid.signer, claims: [] },
      (signer, link) => ({ ...step(signer, link), kid: undefined }),
    );

    expect(result.claims).toHaveLength(2);
  });

  it('should reject a bad signature', async () => {
    const forged = jwt(keyPair().privateKey, { n: 1 }, { kid: 'mid' });
    const error = await rejection(jwtChain.fold([validChain[0], forged], seed, step));

    expect(error).toBeInstanceOf(JwtChain.Error);
    expect(error).toMatchObject({ reason: 'signature', index: 1, name: 'JwtChainError' });
  });

  it('should reject an algorithm other than EdDSA before verifying', async () => {
    const error = await rejection(jwtChain.fold([jwt(root.privateKey, {}, { alg: 'HS256' })], seed, step));

    expect(error).toMatchObject({ reason: 'algorithm', index: 0 });
    expect(verify).not.toHaveBeenCalled();
  });

  it.each([
    ['header', { kid: 'other' }, {}],
    ['claims', {}, { kid: 'other' }],
  ])('should reject a foreign kid in the %s before verifying', async (_, header, claims) => {
    const error = await rejection(jwtChain.fold([jwt(root.privateKey, claims, header)], seed, step));

    expect(error).toMatchObject({ reason: 'unknown-key', index: 0 });
    expect(error.message).toContain('"other"');
    expect(verify).not.toHaveBeenCalled();
  });

  it.each([
    ['two segments', 'a.b'],
    ['four segments', 'a.b.c.d'],
    ['segments that are not JSON', 'bm90IGpzb24.bm90IGpzb24.c2ln'],
    ['segments that are not objects', `${base64Url([1])}.${base64Url('claims')}.c2ln`],
    ['a value that is not a string', 42 as unknown as string],
  ])('should reject %s as malformed', async (_, token) => {
    const error = await rejection(jwtChain.fold([validChain[0], token], seed, step));

    expect(error).toMatchObject({ reason: 'malformed', index: 1 });
  });

  it('should reject a signer key that cannot be imported', async () => {
    const error = await rejection(jwtChain.fold([validChain[0]], { ...seed, key: 'AAAA' }, step));

    expect(error).toMatchObject({ reason: 'algorithm', index: 0 });
  });

  it('should stop at the failing link and report its index', async () => {
    const later = jest.fn(step);
    const broken = [validChain[0], 'x.y', validChain[1]];
    const error = await rejection(jwtChain.fold(broken, seed, later));

    expect(error).toMatchObject({ reason: 'malformed', index: 1 });
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('should pass on what step throws', async () => {
    const failure = new Error('not allowed here');

    await expect(
      jwtChain.fold(validChain, seed, () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
  });

  it('should verify each signature once, and again after clear', async () => {
    await jwtChain.fold(validChain, seed, step);
    await jwtChain.fold(validChain, seed, step);
    expect(verify).toHaveBeenCalledTimes(2);

    jwtChain.clear();
    await jwtChain.fold(validChain, seed, step);
    expect(verify).toHaveBeenCalledTimes(4);
  });

  it('should not cache a failed verification', async () => {
    const forged = jwt(keyPair().privateKey, { n: 0 }, { kid: 'root' });

    await rejection(jwtChain.fold([forged], seed, step));
    await rejection(jwtChain.fold([forged], seed, step));
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it('should cache per signer key', async () => {
    const link = validChain[0];

    await jwtChain.fold([link], seed, step);

    const error = await rejection(jwtChain.fold([link], { ...intermediate.signer, kid: 'root', claims: [] }, step));

    expect(error).toMatchObject({ reason: 'signature', index: 0 });
    expect(verify).toHaveBeenCalledTimes(2);
  });
});
