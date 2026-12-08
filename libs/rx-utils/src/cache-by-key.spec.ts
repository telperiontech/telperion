import { firstValueFrom, Observable, of, Subject, throwError } from 'rxjs';

import { cacheByKey } from './cache-by-key';

interface Config {
  id: string;
  secret: string;
}

/** A `create` that counts its calls and answers with the results given, in turn */
function creator<T>(...results: Array<() => Observable<T>>) {
  const calls: string[] = [];
  const create = (config: Config) => (calls.push(config.id), results[calls.length - 1]());

  return { calls, create };
}

describe('cacheByKey', () => {
  const acme: Config = { id: 'acme', secret: 's1' };

  it('creates an entry once and replays it to every subscriber', async () => {
    const { calls, create } = creator(() => of('client-1'));
    const cache = cacheByKey(create, { key: (config: Config) => config.id });

    expect(await firstValueFrom(cache.get(acme))).toBe('client-1');
    expect(await firstValueFrom(cache.get({ ...acme }))).toBe('client-1');
    expect(calls).toEqual(['acme']);
  });

  it('creates nothing before the entry is subscribed', () => {
    const { calls, create } = creator(() => of('client-1'));
    const cache = cacheByKey(create, { key: (config: Config) => config.id });

    cache.get(acme);

    expect(calls).toEqual([]);
    expect([...cache.keys()]).toEqual(['acme']);
  });

  it('shares a pending creation between concurrent subscribers', async () => {
    const pending = new Subject<string>();
    const { calls, create } = creator(() => pending);
    const cache = cacheByKey(create, { key: (config: Config) => config.id });

    const first = firstValueFrom(cache.get(acme));
    const second = firstValueFrom(cache.get(acme));
    pending.next('client-1');
    pending.complete();

    expect(await Promise.all([first, second])).toEqual(['client-1', 'client-1']);
    expect(calls).toEqual(['acme']);
  });

  it('keeps an entry per key', async () => {
    const { calls, create } = creator(
      () => of('client-1'),
      () => of('client-2'),
    );
    const cache = cacheByKey(create, { key: (config: Config) => `${config.id}|${config.secret}` });

    expect(await firstValueFrom(cache.get(acme))).toBe('client-1');
    expect(await firstValueFrom(cache.get({ ...acme, secret: 's2' }))).toBe('client-2');
    expect(calls).toEqual(['acme', 'acme']);
  });

  it('drops a failed entry, so the next get creates it again', async () => {
    const { calls, create } = creator<string>(
      () => throwError(() => new Error('unreachable')),
      () => of('client-2'),
    );
    const cache = cacheByKey(create, { key: (config: Config) => config.id });

    await expect(firstValueFrom(cache.get(acme))).rejects.toThrow('unreachable');
    expect([...cache.keys()]).toEqual([]);
    expect(await firstValueFrom(cache.get(acme))).toBe('client-2');
    expect(await firstValueFrom(cache.get(acme))).toBe('client-2');
    expect(calls).toEqual(['acme', 'acme']);
  });

  it('accepts promises and keys by the input itself by default', async () => {
    let calls = 0;
    const cache = cacheByKey((url: string) => Promise.resolve(`${url} (${++calls})`));

    expect(await firstValueFrom(cache.get('https://example.com'))).toBe('https://example.com (1)');
    expect(await firstValueFrom(cache.get('https://example.com'))).toBe('https://example.com (1)');
    expect([...cache.keys()]).toEqual(['https://example.com']);
  });

  it('creates an entry again after delete', async () => {
    const { calls, create } = creator(
      () => of('client-1'),
      () => of('client-2'),
    );
    const cache = cacheByKey(create, { key: (config: Config) => config.id });

    expect(await firstValueFrom(cache.get(acme))).toBe('client-1');
    cache.delete(acme);
    expect(await firstValueFrom(cache.get(acme))).toBe('client-2');
    expect(calls).toEqual(['acme', 'acme']);
  });

  it('does not drop a newer entry when an older one fails', async () => {
    const failing = new Subject<string>();
    const { create } = creator(
      () => failing,
      () => of('client-2'),
    );
    const cache = cacheByKey(create, { key: (config: Config) => config.id });

    const old = firstValueFrom(cache.get(acme));
    cache.delete(acme);
    expect(await firstValueFrom(cache.get(acme))).toBe('client-2');
    failing.error(new Error('late failure'));

    await expect(old).rejects.toThrow('late failure');
    expect([...cache.keys()]).toEqual(['acme']);
  });
});
