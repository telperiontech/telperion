import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { pkceChallenge, randomToken, sha256 } from '@telperion/node-utils/crypto';

import { SignInCodes } from './sign-in-codes';
import type { StoredSignInCode } from './sign-in-codes-options';

describe('SignInCodes', () => {
  const verifier = randomToken();
  const challenge = SignInCodes.challenge(pkceChallenge(verifier));
  let stored: Map<string, StoredSignInCode<{ userId: string }>>;
  let codes: SignInCodes<{ userId: string }>;
  const refusal = (request: { code: string; verifier: string }) => codes.redeem(request).then(() => null, (error: unknown) => error);

  beforeEach(() => {
    stored = new Map();
    codes = new SignInCodes({
      store: {
        add: code => stored.set(code.codeHash, code),
        take: async codeHash => {
          const found = stored.get(codeHash);
          await Promise.resolve();

          return stored.delete(codeHash) ? found : null;
        },
      },
    });
  });

  afterEach(() => vi.useRealTimers());

  it('gives the grant to the browser that began the sign-in, once', async () => {
    const issued = await codes.issue(challenge, { userId: 'ada' });

    expect(issued).toEqual({ code: expect.stringMatching(/^[\w-]{43}$/), challenge });
    expect(await codes.redeem({ code: issued.code, verifier })).toEqual({ userId: 'ada' });
    expect(await refusal({ code: issued.code, verifier })).toBeInstanceOf(UnauthorizedException);
  });

  it('stores the hash of the code, never the code', async () => {
    const { code } = await codes.issue(challenge, { userId: 'ada' });

    expect([...stored.keys()]).toEqual([sha256(code, 'hex')]);
    expect(JSON.stringify([...stored.values()])).not.toContain(code);
  });

  it('spends the code on a wrong verifier', async () => {
    const { code } = await codes.issue(challenge, { userId: 'ada' });

    expect(await refusal({ code, verifier: randomToken() })).toBeInstanceOf(UnauthorizedException);
    expect(await refusal({ code, verifier })).toBeInstanceOf(UnauthorizedException);
  });

  it('lets one of two redeems at once win', async () => {
    const { code } = await codes.issue(challenge, { userId: 'ada' });
    const results = await Promise.allSettled([codes.redeem({ code, verifier }), codes.redeem({ code, verifier })]);

    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('refuses a code after its lifetime', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });

    const [first, second] = [await codes.issue(challenge, { userId: 'ada' }), await codes.issue(challenge, { userId: 'ada' })];

    vi.setSystemTime(Date.now() + 59_999);
    expect(await codes.redeem({ code: first.code, verifier })).toEqual({ userId: 'ada' });
    vi.setSystemTime(Date.now() + 1);
    expect(await refusal({ code: second.code, verifier })).toBeInstanceOf(UnauthorizedException);
  });

  it('refuses an unknown, a used, an expired and another browser\'s code alike', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });

    const expired = await codes.issue(challenge, { userId: 'ada' });
    vi.setSystemTime(Date.now() + 60_000);

    const used = await codes.issue(challenge, { userId: 'ada' });
    await codes.redeem({ code: used.code, verifier });

    const other = await codes.issue(challenge, { userId: 'ada' });
    const refusals = await Promise.all([
      refusal({ code: randomToken(), verifier }),
      refusal({ code: used.code, verifier }),
      refusal({ code: expired.code, verifier }),
      refusal({ code: other.code, verifier: randomToken() }),
    ]);

    expect(new Set(refusals.map(error => JSON.stringify((error as UnauthorizedException).getResponse()))).size).toBe(1);
  });

  it.each([undefined, '', 'short', 'x'.repeat(42), `${'x'.repeat(42)}~`, ['x'.repeat(43)]])('refuses the verifier %j without spending the code', async malformed => {
    const { code } = await codes.issue(challenge, { userId: 'ada' });
    const verdict = refusal({ code, verifier: malformed as string });

    // `~` is fine in a verifier: well-formed, but wrong
    expect(await verdict).toBeInstanceOf(malformed === `${'x'.repeat(42)}~` ? UnauthorizedException : BadRequestException);
    expect(stored.size).toBe(malformed === `${'x'.repeat(42)}~` ? 0 : 1);
  });

  it.each([undefined, '', 'x'.repeat(42), 'x'.repeat(44), `${'x'.repeat(43)}\n`, `${'x'.repeat(42)}=`, ['x'.repeat(43)]])('takes no challenge %j', async malformed => {
    expect(() => SignInCodes.challenge(malformed)).toThrow(BadRequestException);
    // Not even one that skipped the check
    await expect(codes.issue(malformed as never, { userId: 'ada' })).rejects.toBeInstanceOf(BadRequestException);
    expect(stored.size).toBe(0);
  });

  it('refuses an unchecked challenge at compile time', () => {
    // @ts-expect-error a plain string was not checked
    const issue = () => codes.issue('x', { userId: 'ada' });

    expect(issue).toBeTypeOf('function');
  });
});
