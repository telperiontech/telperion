import { EnvValidationError } from './env-validation-error';
import { substituteEnv } from './substitute-env';

describe('substituteEnv', () => {
  const env = { HOST: 'db.example.com', PORT: '5432', SECRET: 's3cr3t' };

  it('replaces references in every string of nested arrays and objects', () => {
    const config = {
      database: { url: 'postgres://${HOST}:${PORT}/app', replicas: ['${HOST}', 'other'] },
      clients: [{ id: 'web', secret: '${SECRET}' }],
    };

    expect(substituteEnv(config, env)).toEqual({
      database: { url: 'postgres://db.example.com:5432/app', replicas: ['db.example.com', 'other'] },
      clients: [{ id: 'web', secret: 's3cr3t' }],
    });
  });

  it('does not change the given value', () => {
    const config = { secret: '${SECRET}' };

    substituteEnv(config, env);

    expect(config).toEqual({ secret: '${SECRET}' });
  });

  it('keeps other values as they are', () => {
    const date = new Date(0);
    const config = { port: 80, enabled: true, none: null, missing: undefined, date };
    const result = substituteEnv(config, env);

    expect(result).toEqual(config);
    expect(result.date).toBe(date);
  });

  it('leaves bcrypt hashes and other dollar signs alone', () => {
    const hash = '$2b$10$abcdefghijklmnopqrstuv';

    expect(substituteEnv({ hash, price: '$5', partial: '$SECRET', open: '${SECRET' }, env)).toEqual({
      hash,
      price: '$5',
      partial: '$SECRET',
      open: '${SECRET',
    });
  });

  it('substitutes a top-level string', () => {
    expect(substituteEnv('${HOST}', env)).toBe('db.example.com');
  });

  it('reads process.env by default', () => {
    process.env['SUBSTITUTE_ENV_TEST'] = 'from-process';

    expect(substituteEnv('${SUBSTITUTE_ENV_TEST}')).toBe('from-process');

    delete process.env['SUBSTITUTE_ENV_TEST'];
  });

  it('reports every unset or empty variable once, by name only', () => {
    const run = () => substituteEnv({ a: '${MISSING}', b: ['${EMPTY}', '${MISSING}'], c: '${SECRET}' }, { ...env, EMPTY: '' });

    expect(run).toThrow(EnvValidationError);

    try {
      run();
    } catch (error) {
      expect((error as EnvValidationError).problems).toEqual([
        'MISSING is referenced in the configuration but not set',
        'EMPTY is referenced in the configuration but not set',
      ]);
      expect((error as Error).message).not.toContain('s3cr3t');
    }
  });
});
