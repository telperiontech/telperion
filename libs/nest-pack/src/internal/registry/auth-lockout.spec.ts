import { AuthLockout } from './auth-lockout';

describe('AuthLockout', () => {
  it('locks an IP out after its failed attempts, until the window ends', () => {
    const clock = { now: 0 };
    const lockout = new AuthLockout({ attempts: 2, window: 10_000 }, () => clock.now);

    lockout.fail('a');
    expect(lockout.retryAfter('a')).toBeUndefined();
    clock.now = 4_500;
    lockout.fail('a');
    expect(lockout.retryAfter('a')).toBe(6);
    expect(lockout.retryAfter('b')).toBeUndefined();
    clock.now = 10_000;
    expect(lockout.retryAfter('a')).toBeUndefined();
  });
});
