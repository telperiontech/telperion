import { EMPTY, firstValueFrom, Observable, of, Subject, throwError, timer } from 'rxjs';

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

  describe('dropOn', () => {
    /** A cache whose entries hold `<id> <n>`, counting the creations, and drop at `dropOn` */
    const counting = (dropOn: (value: string) => Observable<unknown> | Promise<unknown>) => {
      let calls = 0;

      return cacheByKey((id: string) => of(`${id} ${++calls}`), { dropOn });
    };

    it('drops the entry at the first value, so the next get creates it again', async () => {
      const done = new Subject<void>();
      const asked: string[] = [];
      const cache = counting(value => (asked.push(value), done));

      expect(await firstValueFrom(cache.get('a'))).toBe('a 1');
      expect(await firstValueFrom(cache.get('a'))).toBe('a 1');
      expect(asked).toEqual(['a 1']);

      done.next();

      expect([...cache.keys()]).toEqual([]);
      expect(done.observed).toBe(false);
      expect(await firstValueFrom(cache.get('a'))).toBe('a 2');
    });

    it('drops only the entry it was asked for', async () => {
      const done = new Subject<void>();
      const cache = counting(value => (value.startsWith('a') ? done : EMPTY));

      await Promise.all([firstValueFrom(cache.get('a')), firstValueFrom(cache.get('b'))]);
      done.next();

      expect([...cache.keys()]).toEqual(['b']);
    });

    it('drops the entry after a time', async () => {
      jest.useFakeTimers();

      try {
        const cache = counting(() => timer(1_000));

        cache.get('a').subscribe();
        jest.advanceTimersByTime(999);
        expect([...cache.keys()]).toEqual(['a']);
        jest.advanceTimersByTime(1);
        expect([...cache.keys()]).toEqual([]);
      } finally {
        jest.useRealTimers();
      }
    });

    it('accepts a promise', async () => {
      const cache = counting(() => Promise.resolve());

      cache.get('a').subscribe();
      await new Promise(resolve => setTimeout(resolve));

      expect([...cache.keys()]).toEqual([]);
    });

    it('keeps the entry when it completes without a value', async () => {
      const cache = counting(() => EMPTY);

      expect(await firstValueFrom(cache.get('a'))).toBe('a 1');
      expect(await firstValueFrom(cache.get('a'))).toBe('a 1');
    });

    it.each([
      ['errors', () => throwError(() => new Error('no expiry'))],
      ['throws', () => { throw new Error('no expiry'); }],
      ['drops at once', () => of(null)],
    ])('still gives the value to its subscriber when it %s, and drops the entry', async (_, dropOn: () => Observable<unknown>) => {
      const cache = counting(dropOn);

      expect(await firstValueFrom(cache.get('a'))).toBe('a 1');
      expect([...cache.keys()]).toEqual([]);
    });

    it('waits for the value before it is asked, and not for a deleted entry', () => {
      const pending = new Subject<string>();
      const asked: string[] = [];
      const cache = cacheByKey((_: string) => pending, { dropOn: value => (asked.push(value), EMPTY) });
      const received: string[] = [];

      cache.get('a').subscribe(value => received.push(value));
      expect(asked).toEqual([]);

      cache.delete('a');
      pending.next('late');

      expect(received).toEqual(['late']);
      expect(asked).toEqual([]);
    });

    it('is unsubscribed when the entry is deleted', () => {
      const done = new Subject<void>();
      const cache = counting(() => done);

      cache.get('a').subscribe();
      expect(done.observed).toBe(true);
      cache.delete('a');
      expect(done.observed).toBe(false);
    });

    it('follows the newest value of a create with several', () => {
      const values = new Subject<string>();
      const done = { first: new Subject<void>(), second: new Subject<void>() };
      const cache = cacheByKey((_: string) => values, { dropOn: value => done[value as keyof typeof done] });

      cache.get('a').subscribe();
      values.next('first');
      values.next('second');

      expect(done.first.observed).toBe(false);
      done.second.next();
      expect([...cache.keys()]).toEqual([]);
    });
  });
});
