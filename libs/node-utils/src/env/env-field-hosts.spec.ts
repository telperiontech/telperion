import { defineEnv } from './define-env';
import { EnvField } from './env-field';
import { EnvFieldError } from './env-field-error';
import { EnvValidationError } from './env-validation-error';

describe('EnvField.hosts', () => {
  const hosts = EnvField.hosts();

  it('admits every host when the variable is unset', () => {
    const list = hosts(undefined);

    expect(list.size).toBe(0);
    expect(list.admits('anything.example.net')).toBe(true);
  });

  it('takes the fallback entries when the variable is unset', () => {
    const list = EnvField.hosts(['idp.example.com'])(undefined);

    expect(list.admits('idp.example.com')).toBe(true);
    expect(list.admits('other.example.com')).toBe(false);
  });

  it('reads comma-separated hosts and wildcards', () => {
    const list = hosts('idp.example.com, *.example.org');

    expect(list.size).toBe(2);
    expect(list.admits('IDP.example.com')).toBe(true);
    expect(list.admits('tenant.example.org')).toBe(true);
    expect(list.admits('example.org')).toBe(false);
  });

  it.each(['https://idp.example.com', 'idp.example.com:443', 'idp.example.com, *'])('refuses %j', (value) => {
    expect(() => hosts(value)).toThrow(EnvFieldError);
  });

  it('reports a bad entry through defineEnv without the value', () => {
    const validate = defineEnv({ fields: { ISSUER_HOSTS: EnvField.hosts() } });

    expect(() => validate({ ISSUER_HOSTS: 'https://secret.example.com' })).toThrow(EnvValidationError);
    expect(() => validate({ ISSUER_HOSTS: 'https://secret.example.com' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret') }),
    );
    expect(validate({ ISSUER_HOSTS: '*.example.com' }).ISSUER_HOSTS.admits('idp.example.com')).toBe(true);
  });
});
