import { of } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { untilLast } from './until-last';

describe('untilLast', () => {
  const scheduler = () => new TestScheduler((actual, expected) => expect(actual).toEqual(expected));

  it('emits the last value, then completes and unsubscribes from the source', () => {
    scheduler().run(({ cold, expectObservable, expectSubscriptions }) => {
      const source = cold('a-b-L-c-|');

      expectObservable(source.pipe(untilLast(value => value === 'L'))).toBe('a-b-(L|)');
      expectSubscriptions(source.subscriptions).toBe('^---!');
    });
  });

  it('completes with the source when no value is the last one', () => {
    scheduler().run(({ cold, expectObservable }) => {
      expectObservable(cold('a-b-|').pipe(untilLast(() => false))).toBe('a-b-|');
    });
  });

  it('passes errors', () => {
    scheduler().run(({ cold, expectObservable }) => {
      expectObservable(cold('a-#').pipe(untilLast(() => false))).toBe('a-#');
    });
  });

  it('passes the index', () => {
    const values: string[] = [];

    of('a', 'b', 'c', 'd').pipe(untilLast((_, index) => index === 1)).subscribe(value => values.push(value));

    expect(values).toEqual(['a', 'b']);
  });

  it('ends a synchronous source on its last value', () => {
    const values: number[] = [];
    const complete = jest.fn();

    of(1, 2, 3, 4).pipe(untilLast(value => value === 3)).subscribe({ next: value => values.push(value), complete });

    expect(values).toEqual([1, 2, 3]);
    expect(complete).toHaveBeenCalledTimes(1);
  });
});
