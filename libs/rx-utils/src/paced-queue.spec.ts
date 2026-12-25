import { BehaviorSubject, concatMap, defer, lastValueFrom, map, merge, type Observable, of, range, throwError } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { PacedQueue } from './paced-queue';

/** Runs a marble test in virtual time; one frame is a millisecond */
const marbles = (test: (helpers: Parameters<Parameters<TestScheduler['run']>[0]>[0]) => void) =>
  new TestScheduler((actual, expected) => expect(actual).toEqual(expected)).run(test);
/** `take(cost)`, emitting a name for the marbles */
const named = (line: PacedQueue, cost: number, name: string): Observable<string> => line.take(cost).pipe(map(() => name));

describe('PacedQueue', () => {
  it('emits once the cost is paid at the rate, and completes', () => {
    marbles(({ expectObservable }) => {
      expectObservable(named(new PacedQueue(of(1_000)), 5, 'a')).toBe('5ms (a|)');
    });
  });

  it('shares one line between all callers, in the order they subscribed', () => {
    marbles(({ expectObservable }) => {
      const line = new PacedQueue(of(1_000));

      expectObservable(merge(named(line, 5, 'a'), named(line, 1, 'b'), named(line, 3, 'c'))).toBe('5ms a b 2ms (c|)');
    });
  });

  it('keeps the rate for one caller that asks again after each turn', () => {
    marbles(({ expectObservable }) => {
      const line = new PacedQueue(of(1_000));

      expectObservable(range(1, 3).pipe(concatMap((turn) => named(line, 10, `${turn}`)))).toBe('10ms 1 9ms 2 9ms (3|)');
    });
  });

  it('saves nothing up while the line is idle', () => {
    marbles(({ expectObservable, cold }) => {
      const line = new PacedQueue(of(1_000));

      expectObservable(cold('100ms x|').pipe(concatMap(() => named(line, 5, 'a')))).toBe('105ms (a|)');
    });
  });

  it('passes at once, without a timer, at an infinite rate or for no cost', () => {
    const seen: string[] = [];
    const unlimited = new PacedQueue(of(Infinity));

    named(unlimited, 1e9, 'a').subscribe((name) => seen.push(name));
    named(unlimited, 0, 'b').subscribe((name) => seen.push(name));
    named(new PacedQueue(of(0)), 0, 'c').subscribe((name) => seen.push(name));

    expect(seen).toEqual(['a', 'b', 'c']);
  });

  it('pays what is left at the new rate when the rate changes', () => {
    marbles(({ expectObservable, cold }) => {
      const rate$ = cold('s 9ms f', { s: 1_000, f: 10_000 });

      // 10 of 100 paid in 10 ms, the other 90 in 9 ms
      expectObservable(named(new PacedQueue(rate$), 100, 'a')).toBe('19ms (a|)');
    });
  });

  it('waits at rate 0 and goes on where it was', () => {
    marbles(({ expectObservable, cold }) => {
      const rate$ = cold('r 3ms p 95ms r', { r: 1_000, p: 0 });

      expectObservable(named(new PacedQueue(rate$), 10, 'a')).toBe('106ms (a|)');
    });
  });

  it('goes at the current rate when a turn comes, not at the one of when it was asked', () => {
    marbles(({ expectObservable, cold }) => {
      const rate$ = new BehaviorSubject(1_000);
      const line = new PacedQueue(rate$);

      cold('10ms f', { f: 10_000 }).subscribe((rate) => rate$.next(rate));
      expectObservable(merge(named(line, 10, 'a'), named(line, 100, 'b'))).toBe('10ms a 9ms (b|)');
    });
  });

  it('waits longer than one timer can', () => {
    marbles(({ expectObservable }) => {
      const days = 30 * 24 * 60 * 60;

      expectObservable(named(new PacedQueue(of(1)), days, 'a')).toBe(`${days}s (a|)`);
    });
  });

  it('leaves the line on unsubscribe, while waiting for its turn and during it', () => {
    marbles(({ expectObservable }) => {
      const line = new PacedQueue(of(1_000));

      expectObservable(named(line, 100, 'a'), '^ 9ms !').toBe('-');
      expectObservable(named(line, 100, 'b'), '^ 4ms !').toBe('-');
      expectObservable(named(line, 5, 'c')).toBe('15ms (c|)');
    });
  });

  it('sends an error of the rate to the one whose turn it is, and moves on', () => {
    const error = new Error('no rate');
    const rates = [throwError(() => error), of(Infinity)];
    const line = new PacedQueue(defer(() => rates.shift() as Observable<number>));
    const observer = { next: jest.fn(), error: jest.fn() };
    const next = jest.fn();

    line.take(1).subscribe(observer);
    line.take(1).subscribe(next);

    expect(observer.next).not.toHaveBeenCalled();
    expect(observer.error).toHaveBeenCalledWith(error);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a number', Infinity],
    ['a promise', Promise.resolve(Infinity)],
  ])('takes %s as the rate', async (_, rate) => {
    await expect(lastValueFrom(new PacedQueue(rate).take(5))).resolves.toBeUndefined();
  });

  it('waits in real time', async () => {
    const start = Date.now();

    await lastValueFrom(new PacedQueue(1_000).take(50));

    // Timers may fire a millisecond early
    expect(Date.now() - start).toBeGreaterThanOrEqual(48);
  });
});
