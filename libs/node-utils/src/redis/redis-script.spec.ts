import { createHash } from 'node:crypto';

import { RedisScript, type RedisScriptClient } from './redis-script';

/** A client whose EVALSHA answers as a test tells it; EVAL returns 'evaluated' */
function client(evalsha: () => Promise<unknown>) {
  return {
    evalsha: jest.fn(evalsha),
    eval: jest.fn(() => Promise.resolve('evaluated')),
  };
}

describe('RedisScript', () => {
  const script = new RedisScript('return KEYS[1]');

  it('hashes the source once, as EVALSHA takes it', () => {
    expect(script.sha).toBe(createHash('sha1').update('return KEYS[1]').digest('hex'));
  });

  it('runs with EVALSHA, passing the keys and the arguments', async () => {
    const redis = client(() => Promise.resolve('cached'));

    await expect(script.run(redis as unknown as RedisScriptClient, ['a', 'b'], ['x', 1])).resolves.toBe('cached');
    expect(redis.evalsha).toHaveBeenCalledWith(script.sha, 2, 'a', 'b', 'x', 1);
    expect(redis.eval).not.toHaveBeenCalled();
  });

  it('falls back to EVAL when the server does not have the script', async () => {
    const redis = client(() => Promise.reject(new Error('NOSCRIPT No matching script. Please use EVAL.')));

    await expect(script.run(redis as unknown as RedisScriptClient, ['a'])).resolves.toBe('evaluated');
    expect(redis.eval).toHaveBeenCalledWith('return KEYS[1]', 1, 'a');
  });

  it('passes any other error without EVAL', async () => {
    const error = new Error('ERR Error running script');
    const redis = client(() => Promise.reject(error));

    await expect(script.run(redis as unknown as RedisScriptClient, ['a'])).rejects.toBe(error);
    expect(redis.eval).not.toHaveBeenCalled();
  });
});
