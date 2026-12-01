import { defineEnv } from './define-env';
import type { EnvRules } from './env-rules';
import { EnvValidationError } from './env-validation-error';

const STRONG = 'a-random-secret-of-at-least-32-characters';
const OTHER_STRONG = 'another-random-secret-of-32-characters';
const RULES: EnvRules = {
  required: ['JWT_SECRET', 'DB_HOST'],
  secrets: {
    JWT_SECRET: { placeholders: ['change-me'] },
  },
  production: {
    required: ['TOKEN_ENCRYPTION_KEY'],
    secrets: {
      JWT_SECRET: { minLength: 32, placeholders: ['change-me-in-production'], distinctFrom: ['ADMIN_JWT_SECRET'] },
    },
  },
};
const validate = defineEnv(RULES);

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

describe('defineEnv', () => {
  describe('valid environments', () => {
    it('should return the same environment', () => {
      const env = { JWT_SECRET: 'dev', DB_HOST: 'localhost', OTHER: 1 };

      expect(validate(env)).toBe(env);
    });

    it('should accept a valid production environment', () => {
      const env = { NODE_ENV: 'production', JWT_SECRET: STRONG, DB_HOST: 'db', TOKEN_ENCRYPTION_KEY: 'key', ADMIN_JWT_SECRET: OTHER_STRONG };

      expect(validate(env)).toBe(env);
    });

    it('should accept empty rules', () => {
      expect(defineEnv({})({})).toEqual({});
    });
  });

  describe('required', () => {
    it('should report missing variables', () => {
      expect(problems({ JWT_SECRET: 'dev' })).toEqual(['DB_HOST is required']);
    });

    it.each(['', '   ', '\t\n', null, undefined])('should count %j as missing', value => {
      expect(problems({ JWT_SECRET: 'dev', DB_HOST: value })).toEqual(['DB_HOST is required']);
    });

    it('should accept non-string values', () => {
      expect(problems({ JWT_SECRET: 'dev', DB_HOST: 5432 })).toEqual([]);
    });

    it('should report a variable required in both sets once', () => {
      expect(defineEnv({ required: ['A'], production: { required: ['A'] } }).bind(null, { NODE_ENV: 'production' })).toThrow(
        new EnvValidationError(['A is required']),
      );
    });
  });

  describe('production', () => {
    it('should require production-only variables in production', () => {
      expect(problems({ NODE_ENV: 'production', JWT_SECRET: STRONG, DB_HOST: 'db' })).toEqual(['TOKEN_ENCRYPTION_KEY is required']);
    });

    it.each([undefined, 'development', 'test', 'Production', ' production'])('should relax production rules when NODE_ENV is %j', nodeEnv => {
      expect(problems({ NODE_ENV: nodeEnv, JWT_SECRET: 'change-me-in-production', ADMIN_JWT_SECRET: 'change-me-in-production', DB_HOST: 'db' })).toEqual([]);
    });
  });

  describe('secrets', () => {
    const production = { NODE_ENV: 'production', DB_HOST: 'db', TOKEN_ENCRYPTION_KEY: 'key' };

    it('should refuse placeholders', () => {
      expect(problems({ JWT_SECRET: 'change-me', DB_HOST: 'db' })).toEqual(['JWT_SECRET is a placeholder, set a real secret']);
    });

    it('should refuse placeholders surrounded by whitespace', () => {
      expect(problems({ JWT_SECRET: ' change-me\n', DB_HOST: 'db' })).toEqual(['JWT_SECRET is a placeholder, set a real secret']);
    });

    it('should refuse production placeholders in production', () => {
      expect(problems({ ...production, JWT_SECRET: 'change-me-in-production' })).toEqual([
        'JWT_SECRET is a placeholder, set a real secret',
        'JWT_SECRET must be at least 32 characters',
      ]);
    });

    it('should refuse short secrets', () => {
      expect(problems({ ...production, JWT_SECRET: STRONG.slice(0, 31) })).toEqual(['JWT_SECRET must be at least 32 characters']);
    });

    it('should accept a secret of exactly the minimum length', () => {
      expect(problems({ ...production, JWT_SECRET: STRONG.slice(0, 32) })).toEqual([]);
    });

    it('should refuse a secret equal to another variable', () => {
      expect(problems({ ...production, JWT_SECRET: STRONG, ADMIN_JWT_SECRET: STRONG })).toEqual(['JWT_SECRET must differ from ADMIN_JWT_SECRET']);
    });

    it('should not compare with an unset variable', () => {
      expect(defineEnv({ secrets: { A: { distinctFrom: ['B'] } } })({ A: 'x', B: '  ' })).toEqual({ A: 'x', B: '  ' });
    });

    it('should not check unset secrets', () => {
      expect(defineEnv({ secrets: { A: { minLength: 32, placeholders: [''] } } })({})).toEqual({});
    });
  });

  describe('errors', () => {
    const env = { NODE_ENV: 'production', JWT_SECRET: 'change-me-in-production', ADMIN_JWT_SECRET: 'change-me-in-production' };

    it('should list all problems in one error', () => {
      expect(problems(env)).toEqual([
        'DB_HOST is required',
        'TOKEN_ENCRYPTION_KEY is required',
        'JWT_SECRET is a placeholder, set a real secret',
        'JWT_SECRET must be at least 32 characters',
        'JWT_SECRET must differ from ADMIN_JWT_SECRET',
      ]);
    });

    it('should list the problems in the message', () => {
      expect(() => validate(env)).toThrow(
        [
          'Invalid environment variables:',
          '- DB_HOST is required',
          '- TOKEN_ENCRYPTION_KEY is required',
          '- JWT_SECRET is a placeholder, set a real secret',
          '- JWT_SECRET must be at least 32 characters',
          '- JWT_SECRET must differ from ADMIN_JWT_SECRET',
        ].join('\n'),
      );
    });

    it('should be an Error named EnvValidationError', () => {
      expect(() => validate({})).toThrow(EnvValidationError);
      expect(new EnvValidationError([])).toBeInstanceOf(Error);
      expect(new EnvValidationError([]).name).toBe('EnvValidationError');
    });

    it('should never include secret values', () => {
      const secret = 'leaky-secret-value';
      const message = (() => {
        try {
          return defineEnv({ secrets: { A: { minLength: 64, placeholders: [secret], distinctFrom: ['B'] } } })({ A: secret, B: secret });
        } catch (error) {
          return (error as Error).message;
        }
      })();

      expect(message).toEqual(expect.stringContaining('A must differ from B'));
      expect(message).not.toContain(secret);
    });
  });
});
