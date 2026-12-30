import { EnvValidationError } from '../env/env-validation-error';
import { Smtp } from './smtp';

const timeouts = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000 };

describe('Smtp', () => {
  it('should be null without a server: mail is off', () => {
    expect(Smtp.from({})).toBeNull();
    expect(Smtp.from({ SMTP_URL: ' ', SMTP_HOST: '', MAIL_FROM: 'app@example.com' })).toBeNull();
  });

  it('should read a URL, and require TLS when it has a user', () => {
    expect(Smtp.from({ SMTP_URL: 'smtp://app:secret@smtp.example.com:587', MAIL_FROM: 'App <app@example.com>' })).toEqual({
      transport: { ...timeouts, url: 'smtp://app:secret@smtp.example.com:587', requireTLS: true },
      from: 'App <app@example.com>',
    });
    expect(Smtp.from({ SMTP_URL: 'smtp://localhost:1025', MAIL_FROM: 'app@example.com' })).toMatchObject({ transport: { requireTLS: false } });
  });

  it('should read the parts', () => {
    expect(Smtp.from({ SMTP_HOST: 'smtp.example.com', SMTP_USER: 'app', SMTP_PASSWORD: 'secret', MAIL_FROM: 'app@example.com' })).toEqual({
      transport: { ...timeouts, host: 'smtp.example.com', port: 587, secure: false, auth: { user: 'app', pass: 'secret' }, requireTLS: true },
      from: 'app@example.com',
    });
  });

  it.each([
    [{ SMTP_PORT: '465' }, { port: 465, secure: true }],
    [{ SMTP_SECURE: 'true' }, { port: 465, secure: true }],
    [{ SMTP_PORT: '2465', SMTP_SECURE: 'true' }, { port: 2465, secure: true }],
    [{ SMTP_PORT: '1025' }, { port: 1025, secure: false }],
  ])('should find the port and TLS from %j', (env, transport) => {
    expect(Smtp.from({ SMTP_HOST: 'smtp.example.com', MAIL_FROM: 'app@example.com', ...env })).toMatchObject({ transport });
  });

  it('should let the environment decide about TLS', () => {
    expect(Smtp.from({ SMTP_URL: 'smtp://app:secret@localhost', SMTP_REQUIRE_TLS: 'false', MAIL_FROM: 'app@example.com' })).toMatchObject({ transport: { requireTLS: false } });
    expect(Smtp.from({ SMTP_HOST: 'relay.example.com', SMTP_REQUIRE_TLS: 'true', MAIL_FROM: 'app@example.com' })).toMatchObject({ transport: { requireTLS: true } });
  });

  it('should prefer the URL', () => {
    expect(Smtp.from({ SMTP_URL: 'smtp://a.example.com', SMTP_HOST: 'b.example.com', MAIL_FROM: 'app@example.com' })?.transport).not.toHaveProperty('host');
  });

  it('should read an environment that was read before', () => {
    expect(Smtp.from({ SMTP_HOST: 'smtp.example.com', SMTP_PORT: 465, SMTP_SECURE: false, SMTP_USER: undefined, MAIL_FROM: 'app@example.com' })).toMatchObject({
      transport: { port: 465, secure: false, requireTLS: false },
    });
  });

  it.each([
    [{ SMTP_HOST: 'smtp.example.com' }, /MAIL_FROM is required/],
    [{ SMTP_HOST: 'smtp.example.com', SMTP_PORT: 'x', MAIL_FROM: 'app@example.com' }, /SMTP_PORT must be a number/],
    [{ SMTP_URL: 'app:secret@smtp.example.com', MAIL_FROM: 'app@example.com' }, /SMTP_URL must be an smtp or smtps URL/],
    [{ SMTP_URL: 'https://app:secret@smtp.example.com', MAIL_FROM: 'app@example.com' }, /SMTP_URL must be an smtp or smtps URL/],
  ])('should name the variable that is wrong, never its value (%#)', (env, message) => {
    expect(() => Smtp.from(env)).toThrow(EnvValidationError);
    expect(() => Smtp.from(env)).toThrow(message);
    expect(() => Smtp.from(env)).not.toThrow(/secret/);
  });
});
