import { defineEnv } from './define-env';
import { EnvField } from './env-field';
import { EnvFieldError } from './env-field-error';
import type { EnvRules } from './env-rules';
import { EnvValidationError } from './env-validation-error';
import { parseTrustProxy } from './parse-trust-proxy';
import type { EnvOf } from './typed-env';

/** Compiles only when both types are the same */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

const same = <A, B>(_check: Equal<A, B>) => undefined;
const validate = defineEnv({
  required: ['JWT_SECRET', 'DB_HOST'],
  secrets: { ADMIN_JWT_SECRET: { minLength: 8 } },
  production: { required: ['TOKEN_ENCRYPTION_KEY'], secrets: { JWT_SECRET: { minLength: 32 } } },
  fields: {
    DB_PORT: EnvField.number(5432),
    REDIS_PORT: EnvField.number(),
    DB_SSL: EnvField.boolean(false),
    ALLOW_GUESTS: EnvField.boolean(),
    CORS_ORIGIN: EnvField.list(),
    ICE_SERVERS: EnvField.list(['stun:stun.example.com:3478']),
    REDIS_HOST: EnvField.string('localhost'),
    REDIS_PASSWORD: EnvField.string(),
    TRUST_PROXY: parseTrustProxy,
  },
});

function problems(env: Record<string, unknown>): readonly string[] {
  try {
    validate(env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return error.problems;
    }

    throw error;
  }

  return [];
}

describe('defineEnv fields', () => {
  const base = { JWT_SECRET: 'dev', DB_HOST: 'localhost' };

  it('should return a copy with the parsed fields and every other variable', () => {
    const env = {
      ...base,
      OTHER: 'kept',
      DB_PORT: ' 6543 ',
      REDIS_PORT: '6379',
      DB_SSL: 'TRUE',
      ALLOW_GUESTS: '0',
      CORS_ORIGIN: 'https://a.example.com, ,https://b.example.com ',
      ICE_SERVERS: 'stun:a.example.com',
      REDIS_HOST: ' redis ',
      REDIS_PASSWORD: 'secret',
      TRUST_PROXY: 'loopback, uniquelocal',
    };
    const result = validate(env);

    expect(result).not.toBe(env);
    expect(result).toEqual({
      ...base,
      OTHER: 'kept',
      DB_PORT: 6543,
      REDIS_PORT: 6379,
      DB_SSL: true,
      ALLOW_GUESTS: false,
      CORS_ORIGIN: ['https://a.example.com', 'https://b.example.com'],
      ICE_SERVERS: ['stun:a.example.com'],
      REDIS_HOST: 'redis',
      REDIS_PASSWORD: 'secret',
      TRUST_PROXY: 'loopback, uniquelocal',
    });
    expect(env.DB_PORT).toBe(' 6543 ');
  });

  it.each([undefined, '', '   '])('should use the fallbacks when the fields are %j', value => {
    const env = Object.fromEntries(['DB_PORT', 'REDIS_PORT', 'DB_SSL', 'ALLOW_GUESTS', 'CORS_ORIGIN', 'ICE_SERVERS', 'REDIS_HOST', 'REDIS_PASSWORD', 'TRUST_PROXY'].map(name => [name, value]));

    expect(validate({ ...base, ...env })).toEqual({
      ...base,
      DB_PORT: 5432,
      REDIS_PORT: undefined,
      DB_SSL: false,
      ALLOW_GUESTS: undefined,
      CORS_ORIGIN: [],
      ICE_SERVERS: ['stun:stun.example.com:3478'],
      REDIS_HOST: 'localhost',
      REDIS_PASSWORD: undefined,
      TRUST_PROXY: undefined,
    });
  });

  it('should parse non-string values as text', () => {
    expect(validate({ ...base, DB_PORT: 15432, DB_SSL: true })).toMatchObject({ DB_PORT: 15432, DB_SSL: true });
  });

  it('should not share the fallback list', () => {
    const first = validate(base).ICE_SERVERS;

    first.push('changed');
    expect(validate(base).ICE_SERVERS).toEqual(['stun:stun.example.com:3478']);
  });

  it('should report unreadable values with the other problems, never the values', () => {
    const found = problems({ JWT_SECRET: 'dev', DB_PORT: 'five-four-three-two', REDIS_PORT: 'NaN', DB_SSL: 'yes' });

    expect(found).toEqual(['DB_HOST is required', 'DB_PORT must be a number', 'REDIS_PORT must be a number', 'DB_SSL must be true or false']);
    expect(found.join()).not.toContain('five-four');
  });

  it('should report errors of custom parsers', () => {
    const run = defineEnv({
      fields: {
        URL: value => new URL(value ?? '').href,
        LEVEL: value => (value === 'debug' || value === 'info' ? value : (() => { throw new EnvFieldError('must be debug or info'); })()),
      },
    });

    expect(() => run({ URL: 'not a url with-a-secret', LEVEL: 'trace' })).toThrow(new EnvValidationError(['URL is invalid', 'LEVEL must be debug or info']));
    expect(run({ URL: 'https://example.com', LEVEL: 'info' })).toEqual({ URL: 'https://example.com/', LEVEL: 'info' });
  });

  it('should still return the same environment without fields', () => {
    const env = { A: 'x' };

    expect(defineEnv({ required: ['A'] })(env)).toBe(env);
    expect(defineEnv({ required: ['A'], fields: undefined })(env)).toBe(env);
  });

  describe('types', () => {
    it('should derive the environment from the rules', () => {
      same<
        EnvOf<typeof validate>,
        {
          JWT_SECRET: string;
          DB_HOST: string;
          ADMIN_JWT_SECRET?: string;
          TOKEN_ENCRYPTION_KEY?: string;
          DB_PORT: number;
          REDIS_PORT: number | undefined;
          DB_SSL: boolean;
          ALLOW_GUESTS: boolean | undefined;
          CORS_ORIGIN: string[];
          ICE_SERVERS: string[];
          REDIS_HOST: string;
          REDIS_PASSWORD: string | undefined;
          TRUST_PROXY: boolean | number | string | undefined;
        }
      >(true);
    });

    it('should type the result and keep the other variables of the input', () => {
      const result = validate({ ...base, OTHER: 'kept', DB_PORT: '1' });

      same<typeof result.DB_PORT, number>(true);
      same<typeof result.OTHER, string>(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- NestJS passes Record<string, any>
      same<ReturnType<typeof validate<Record<string, any>>>['DB_SSL'], boolean>(true);
      same<ReturnType<typeof validate<NodeJS.ProcessEnv>>['CORS_ORIGIN'], string[]>(true);
      expect(result.DB_PORT).toBe(1);
    });

    it('should let a field replace a required variable', () => {
      same<EnvOf<ReturnType<typeof defineEnv<{ required: ['PORT']; fields: { PORT: (value: string | undefined) => number } }>>>, { PORT: number }>(true);
    });

    it('should have no undefined in a required field', () => {
      const run = defineEnv({
        required: ['SITE_URL'],
        production: { required: ['API_URL'] },
        fields: { SITE_URL: EnvField.url(), API_URL: EnvField.url(), DOCS_URL: EnvField.url() },
      });

      same<EnvOf<typeof run>, { SITE_URL: string; API_URL: string | undefined; DOCS_URL: string | undefined }>(true);
      expect(() => run({})).toThrow(new EnvValidationError(['SITE_URL is required']));
    });

    it('should name nothing for rules typed as EnvRules', () => {
      const rules: EnvRules = { required: ['A'], secrets: { B: {} } };
      const env = { A: 'x' };
      const result = defineEnv(rules)(env);

      same<EnvOf<ReturnType<typeof defineEnv<EnvRules>>>, {}>(true);
      same<typeof result.A, string>(true);
      expect(result).toBe(env);
    });
  });
});
