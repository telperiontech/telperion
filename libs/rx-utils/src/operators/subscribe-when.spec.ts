import { BehaviorSubject, defer, of, Subject } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { subscribeWhen } from './subscribe-when';

describe('subscribeWhen', () => {
  const scheduler = () => new TestScheduler((actual, expected) => expect(actual).toEqual(expected));

  it('subscribes to the source on the first true of the gate', () => {
    scheduler().run(({ cold, hot, expectObservable, expectSubscriptions }) => {
      const gate = hot('  f--t--f--t--|', { f: false, t: true });
      const source = cold('   a-b-|');

      expectObservable(source.pipe(subscribeWhen(gate))).toBe('---a-b-|');
      expectSubscriptions(source.subscriptions).toBe('---^---!');
      expectSubscriptions(gate.subscriptions).toBe('^--!');
    });
  });

  it('subscribes at once when the gate is already open', () => {
    scheduler().run(({ cold, expectObservable }) => {
      const source = cold('a-|');

      expectObservable(source.pipe(subscribeWhen(new BehaviorSubject(true)))).toBe('a-|');
    });
  });

  it('completes without values when the gate completes closed', () => {
    scheduler().run(({ cold, hot, expectObservable, expectSubscriptions }) => {
      const gate = hot('f--f--|', { f: false });
      const source = cold('a|');

      expectObservable(source.pipe(subscribeWhen(gate))).toBe('------|');
      expectSubscriptions(source.subscriptions).toBe([]);
    });
  });

  it('passes the error of the gate and of the source', () => {
    scheduler().run(({ cold, hot, expectObservable }) => {
      expectObservable(cold('a|').pipe(subscribeWhen(hot('--#')))).toBe('--#');
      expectObservable(cold('-#').pipe(subscribeWhen(hot('t', { t: true })))).toBe('-#');
    });
  });

  it('unsubscribes from the gate and the source', () => {
    scheduler().run(({ cold, hot, expectObservable, expectSubscriptions }) => {
      const gate = hot('--t', { t: true });
      const source = cold('a-b-c-d');

      expectObservable(source.pipe(subscribeWhen(gate)), '^-----!').toBe('--a-b-');
      expectSubscriptions(gate.subscriptions).toBe('^-!');
      expectSubscriptions(source.subscriptions).toBe('--^---!');
    });
  });

  it('does not start a deferred source before the gate opens', () => {
    const gate = new Subject<boolean>();
    const factory = jest.fn(() => of('request'));
    const next = jest.fn();

    defer(factory).pipe(subscribeWhen(gate)).subscribe(next);
    gate.next(false);
    expect(factory).not.toHaveBeenCalled();

    gate.next(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith('request');
  });
});
