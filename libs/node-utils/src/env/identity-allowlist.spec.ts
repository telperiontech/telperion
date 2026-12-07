import { defineEnv } from './define-env';
import { EnvField } from './env-field';
import { EnvFieldError } from './env-field-error';
import { EnvValidationError } from './env-validation-error';
import { IdentityAllowlist } from './identity-allowlist';

const ISSUER = 'https://idp.example.com';
const allowlist = EnvField.identities();
const user = (email: string, subject: string | null = null): IdentityAllowlist.Candidate => ({ email, issuer: subject && ISSUER, subject });

describe('EnvField.identities', () => {
  it('lists nobody when the variable is unset', () => {
    const list = allowlist(undefined);

    expect(list.size).toBe(0);
    expect(list.includes(user('ops@example.com', 'sub-1'))).toBe(false);
  });

  it('takes the fallback entries when the variable is unset', () => {
    expect(EnvField.identities(['ops@example.com'])(undefined).includes(user('ops@example.com'))).toBe(true);
  });

  it('matches emails case-insensitively', () => {
    const list = allowlist('Ops@Example.com, second@example.com');

    expect(list.includes(user('ops@example.com'))).toBe(true);
    expect(list.includes(user('SECOND@example.com'))).toBe(true);
    expect(list.includes(user('other@example.com'))).toBe(false);
  });

  it('matches issuer|subject identities exactly', () => {
    const list = allowlist(`${ISSUER}|sub-1`);

    expect(list.includes(user('anyone@example.com', 'sub-1'))).toBe(true);
    expect(list.includes(user('anyone@example.com', 'sub-2'))).toBe(false);
    expect(list.includes(user('anyone@example.com', 'SUB-1'))).toBe(false);
    expect(list.includes({ email: 'anyone@example.com', issuer: 'https://other.example.com', subject: 'sub-1' })).toBe(false);
  });

  it('matches a candidate without an email, or with only half an identity, by what it has', () => {
    const list = allowlist(`ops@example.com, ${ISSUER}|sub-1`);

    expect(list.includes({ issuer: ISSUER, subject: 'sub-1' })).toBe(true);
    expect(list.includes({ subject: 'sub-1' })).toBe(false);
    expect(list.includes({ email: null, issuer: ISSUER, subject: null })).toBe(false);
    expect(list.includes({})).toBe(false);
  });

  it('counts duplicates once', () => {
    expect(allowlist('ops@example.com, OPS@example.com').size).toBe(1);
  });

  it.each(['not-an-email', 'no-issuer|sub', `${ISSUER}|`, `${ISSUER}| `, `${ISSUER}|a|b`, 'ops@example.com|sub'])('refuses the entry %s', (value) => {
    expect(() => allowlist(value)).toThrow(EnvFieldError);
  });

  it('reports a bad entry through defineEnv without the value', () => {
    const validate = defineEnv({ fields: { ADMINS: EnvField.identities() } });

    expect(() => validate({ ADMINS: 'secret-looking-value' })).toThrow(EnvValidationError);
    expect(() => validate({ ADMINS: 'secret-looking-value' })).toThrow(expect.objectContaining({ message: expect.not.stringContaining('secret-looking-value') }));
    expect(validate({ ADMINS: 'ops@example.com' }).ADMINS.includes(user('ops@example.com'))).toBe(true);
  });
});
