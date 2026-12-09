import { TestScheduler } from 'rxjs/testing';

import { holdTrue } from './hold-true';

describe('holdTrue', () => {
  const scheduler = () => new TestScheduler((actual, expected) => expect(actual).toEqual(expected));
  const flags = { t: true, f: false };

  it('lets true through at once and false after the hold time', () => {
    scheduler().run(({ cold, expectObservable }) => {
      const source = cold('f-t-f------|', flags);

      expectObservable(source.pipe(holdTrue(3))).toBe('f-t----f---|', flags);
    });
  });

  it('keeps true when it comes back within the hold time', () => {
    scheduler().run(({ cold, expectObservable }) => {
      const source = cold('t-f-t-f-----|', flags);

      expectObservable(source.pipe(holdTrue(3))).toBe('t--------f--|', flags);
    });
  });

  it('lets the first value through at once and drops repeats', () => {
    scheduler().run(({ cold, expectObservable }) => {
      expectObservable(cold('f-f-f|', flags).pipe(holdTrue(3))).toBe('f----|', flags);
      expectObservable(cold('t-t-t|', flags).pipe(holdTrue(3))).toBe('t----|', flags);
    });
  });

  it('completes after a false still held when the source completes', () => {
    scheduler().run(({ cold, expectObservable }) => {
      expectObservable(cold('t-f-|', flags).pipe(holdTrue(5))).toBe('t------(f|)', flags);
    });
  });

  it('passes errors through at once', () => {
    scheduler().run(({ cold, expectObservable }) => {
      expectObservable(cold('t-f-#', flags).pipe(holdTrue(5))).toBe('t---#', flags);
    });
  });
});
