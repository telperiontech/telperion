import { TestScheduler } from 'rxjs/testing';

import { exponentialMovingAverage } from './exponential-moving-average';

describe('exponentialMovingAverage', () => {
  const scheduler = () => new TestScheduler((actual, expected) => expect(actual).toEqual(expected));

  it('starts from the first value without a seed', () => {
    scheduler().run(({ cold, expectObservable }) => {
      const source = cold('a-b-c-|', { a: 4, b: 8, c: 0 });

      expectObservable(source.pipe(exponentialMovingAverage(0.5))).toBe('a-b-c-|', { a: 4, b: 6, c: 3 });
    });
  });

  it('starts from the seed', () => {
    scheduler().run(({ cold, expectObservable }) => {
      const source = cold('a-b-|', { a: 1, b: 1 });

      expectObservable(source.pipe(exponentialMovingAverage(0.5, 0))).toBe('a-b-|', { a: 0.5, b: 0.75 });
    });
  });

  it('passes the values unchanged with an alpha of 1', () => {
    scheduler().run(({ cold, expectObservable }) => {
      const values = { a: 3, b: 7, c: 1 };

      expectObservable(cold('a-b-c|', values).pipe(exponentialMovingAverage(1, 100))).toBe('a-b-c|', values);
    });
  });

  it('passes errors through', () => {
    scheduler().run(({ cold, expectObservable }) => {
      expectObservable(cold('a-#', { a: 2 }).pipe(exponentialMovingAverage(0.5))).toBe('a-#', { a: 2 });
    });
  });
});
