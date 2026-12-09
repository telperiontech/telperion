import { decodeProtectedHeader, SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';

import { TestSigningKeys } from './test-signing-keys';

describe('TestSigningKeys', () => {
  it('should start keys whose first key is the given one', async () => {
    const pem = TestSigningKeys.pem('first');
    const keys = await TestSigningKeys.start(pem, 'svc');
    const { kid, privateKey } = await keys.signer();
    const token = await new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid }).sign(privateKey);

    expect(kid).toBe('first');
    expect(decodeProtectedHeader(token).kid).toBe('first');
    expect((await keys.jwks()).keys.map(key => key.kid)).toEqual(['first']);
    keys.onApplicationShutdown();
  });

  it('should make a new key by default', async () => {
    const keys = await TestSigningKeys.start();

    expect((await keys.signer()).kid).toBe('k1');
    keys.onApplicationShutdown();
  });
});
