import { defineEnv } from './define-env';
import { EnvField } from './env-field';
import { EnvFieldError } from './env-field-error';
import { EnvValidationError } from './env-validation-error';

describe('EnvField.url', () => {
  const url = EnvField.url();

  it.each([
    ['https://api.example.com', 'https://api.example.com'],
    ['https://api.example.com/', 'https://api.example.com'],
    ['http://localhost:3000//', 'http://localhost:3000'],
    ['HTTPS://API.Example.com:443/v1/', 'https://api.example.com/v1'],
  ])('reads %j as %j', (value, address) => {
    expect(url(value)).toBe(address);
  });

  it.each(['api.example.com', 'localhost:3000', '/v1', 'https://', 'ftp://example.com', 'javascript:alert(1)'])('refuses %j', value => {
    expect(() => url(value)).toThrow(new EnvFieldError('must be an http or https URL'));
  });

  it('is undefined, or the fallback read like a value, when the variable is unset', () => {
    expect(url(undefined)).toBeUndefined();
    expect(EnvField.url('http://localhost:3000/')(undefined)).toBe('http://localhost:3000');
    expect(EnvField.url('http://localhost:3000')('https://example.com/')).toBe('https://example.com');
  });

  it('reports a bad address through defineEnv without the value', () => {
    const validate = defineEnv({ fields: { API_URL: EnvField.url() } });

    expect(() => validate({ API_URL: 'secret.example.com' })).toThrow(new EnvValidationError(['API_URL must be an http or https URL']));
  });
});
