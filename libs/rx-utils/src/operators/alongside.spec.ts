import { defer, ignoreElements, interval, map, of, Subject, tap } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { alongside } from './alongside';
import { untilLast } from './until-last';

describe('alongside', () => {
  const scheduler = () => new TestScheduler((actual, expected) => expect(actual).toEqual(expected));

  it('merges the background into the output and stops it when the source completes', () => {
    scheduler().run(({ cold, hot, expectObservable, expectSubscriptions }) => {
      const source = cold('--a---b----|');
      const heartbeat = hot('-h--h--h--h--h');

      expectObservable(source.pipe(alongside(heartbeat))).toBe('-ha-h-bh--h|');
      expectSubscriptions(source.subscriptions).toBe('^----------!');
      expectSubscriptions(heartbeat.subscriptions).toBe('^----------!');
    });
  });

  it('stops the background after the last value, which is still emitted', () => {
    scheduler().run(({ cold, expectObservable, expectSubscriptions }) => {
      const source = cold('a--b--L--c--|');
      const lease = cold('r-r-r-r-r-r-r-r');

      expectObservable(source.pipe(untilLast(value => value === 'L'), alongside(lease.pipe(ignoreElements())))).toBe('a--b--(L|)');
      expectSubscriptions(lease.subscriptions).toBe('^-----!');
    });
  });

  it('runs several streams, and keeps going when one of them completes early', () => {
    scheduler().run(({ cold, expectObservable }) => {
      const source = cold('------|');

      expectObservable(source.pipe(alongside(cold('x|'), cold('--y--y--y')))).toBe('x-y--y|');
    });
  });

  it('errors with the source and stops the background', () => {
    scheduler().run(({ cold, expectObservable, expectSubscriptions }) => {
      const background = cold('-b---b');

      expectObservable(cold('---#').pipe(alongside(background))).toBe('-b-#');
      expectSubscriptions(background.subscriptions).toBe('^--!');
    });
  });

  it('errors with a background stream and unsubscribes from the source', () => {
    scheduler().run(({ cold, expectObservable, expectSubscriptions }) => {
      const source = cold('a-a-a-a-|');

      expectObservable(source.pipe(alongside(cold('---#')))).toBe('a-a#');
      expectSubscriptions(source.subscriptions).toBe('^--!');
    });
  });

  it('stops the background when the output is unsubscribed', () => {
    scheduler().run(({ cold, expectObservable, expectSubscriptions }) => {
      const background = cold('-b---b');

      expectObservable(cold('a-------|').pipe(alongside(background)), '^--!').toBe('ab-');
      expectSubscriptions(background.subscriptions).toBe('^--!');
    });
  });

  it('subscribes once to a synchronous source and stops the background after it', () => {
    const subscriptions = jest.fn();
    const background = new Subject<string>();
    const values: string[] = [];
    const complete = jest.fn();

    defer(() => {
      subscriptions();

      return of('a', 'L', 'b');
    }).pipe(
      untilLast(value => value === 'L'),
      alongside(background),
    ).subscribe({ next: value => values.push(value), complete });

    background.next('late');

    expect(subscriptions).toHaveBeenCalledTimes(1);
    expect(values).toEqual(['a', 'L']);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(background.observed).toBe(false);
  });

  it('emits synchronous background values before the source', () => {
    const values: string[] = [];
    const stopped = jest.fn();

    of('a').pipe(
      alongside(of('first'), interval(1000).pipe(map(String), tap({ unsubscribe: stopped }))),
    ).subscribe(value => values.push(value));

    expect(values).toEqual(['first', 'a']);
    expect(stopped).toHaveBeenCalledTimes(1);
  });

  it('passes the source through without background streams', () => {
    scheduler().run(({ cold, expectObservable }) => {
      expectObservable(cold('a-b|').pipe(alongside())).toBe('a-b|');
    });
  });
});
