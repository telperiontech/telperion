import { pkceChallenge } from './pkce-challenge';
import { randomToken } from './random-token';

describe('PKCE Challenge Function', () => {
  it('should match the S256 example of RFC 7636 (Appendix B)', async () => {
    await expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).resolves.toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('should give 43 base64url characters without padding', async () => {
    await expect(pkceChallenge(randomToken())).resolves.toMatch(/^[\w-]{43}$/);
  });
});
