import { pkceChallenge } from '@telperion/js-utils/crypto';
import { MemoryStorage } from '@telperion/reactive-storage/memory-storage';
import { ReactiveWebStorage } from '@telperion/reactive-storage/reactive-web-storage';
import { firstValueFrom } from 'rxjs';

import { PendingSignIns, type PendingSignInsOptions } from './pending-sign-ins';

describe('PendingSignIns', () => {
  const open = (web = new MemoryStorage(), options?: PendingSignInsOptions) => {
    const pending = new PendingSignIns(new ReactiveWebStorage(web, 'app'), options);

    return {
      web,
      begin: () => firstValueFrom(pending.begin()),
      take: (challenge: string | null) => firstValueFrom(pending.take(challenge)),
    };
  };
  const minutes = (count: number) => vi.setSystemTime(Date.now() + count * 60_000);

  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('gives the verifier of a challenge once, and forgets it', async () => {
    const { begin, take, web } = open();
    const challenge = await begin();
    const verifier = await take(challenge);

    expect(verifier).toMatch(/^[\w-]{43}$/);
    await expect(pkceChallenge(verifier)).resolves.toBe(challenge);
    await expect(take(challenge)).rejects.toBeInstanceOf(PendingSignIns.Unknown);
    expect(web.getItem('app/sign-ins') ?? '').not.toContain(verifier);
  });

  it('has stored the verifier when it gives the challenge, for every tab', async () => {
    const web = new MemoryStorage();
    const [one, other] = [open(web), open(web)];
    const [first, second] = [await one.begin(), await other.begin()];

    await expect(pkceChallenge(await other.take(first))).resolves.toBe(first);
    await expect(pkceChallenge(await one.take(second))).resolves.toBe(second);
  });

  it.each([null, '', 'x'.repeat(43), '__proto__', 'constructor', 'a.b'])('knows no sign-in %j, and leaves the others', async challenge => {
    const { begin, take } = open();
    const known = await begin();

    await expect(take(challenge)).rejects.toBeInstanceOf(PendingSignIns.Unknown);
    await expect(take(`${known}.verifier`)).rejects.toBeInstanceOf(PendingSignIns.Unknown);
    await expect(pkceChallenge(await take(known))).resolves.toBe(known);
  });

  it('forgets a sign-in that took too long when the next one begins', async () => {
    const { begin, take, web } = open();
    const old = await begin();
    minutes(10);

    const recent = await begin();
    minutes(6);
    await expect(take(old)).rejects.toBeInstanceOf(PendingSignIns.Unknown);
    await begin();

    expect(Object.keys(JSON.parse(web.getItem('app/sign-ins')!))).toHaveLength(2);
    await expect(pkceChallenge(await take(recent))).resolves.toBe(recent);
  });

  it('begins next to entries it did not make, and drops them', async () => {
    const { begin, take, web } = open(undefined, { store: 'mine', lifetime: 60_000 });
    web.setItem('app/mine', JSON.stringify({ a: null, b: 'x', c: { begun: 'never' } }));

    const challenge = await begin();

    expect(Object.keys(JSON.parse(web.getItem('app/mine')!))).toEqual([challenge]);
    await expect(pkceChallenge(await take(challenge))).resolves.toBe(challenge);
  });
});
