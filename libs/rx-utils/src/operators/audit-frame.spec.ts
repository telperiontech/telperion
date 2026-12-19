import { takeUntil } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { auditFrame } from './audit-frame';

describe('auditFrame', () => {
  const scheduler = () => new TestScheduler((actual, expected) => expect(actual).toEqual(expected));

  it('emits the latest value of each animation frame', () => {
    scheduler().run(({ animate, cold, expectObservable }) => {
      animate('---x---x---x');

      const source = cold('ab-c--de----|');

      expectObservable(source.pipe(auditFrame())).toBe('---b---d---e|');
    });
  });

  it('waits for the next frame after each emission, not for a fixed time', () => {
    scheduler().run(({ animate, cold, expectObservable }) => {
      animate('-x-x-x-x-x');

      const source = cold('a-b-c-d|');

      expectObservable(source.pipe(auditFrame())).toBe('-a-b-c-(d|)');
    });
  });

  it('emits a value still waiting for its frame when the source completes, then completes', () => {
    scheduler().run(({ animate, cold, expectObservable }) => {
      animate('-----x');

      expectObservable(cold('ab|').pipe(auditFrame())).toBe('-----(b|)');
    });
  });

  it('loses the waiting value to a takeUntil placed after it', () => {
    scheduler().run(({ animate, cold, expectObservable }) => {
      animate('-----x');

      const stop = cold('--x');

      expectObservable(cold('ab---').pipe(takeUntil(stop), auditFrame())).toBe('-----(b|)');
      expectObservable(cold('ab---').pipe(auditFrame(), takeUntil(stop))).toBe('--|');
    });
  });

  it('passes errors at once', () => {
    scheduler().run(({ animate, cold, expectObservable }) => {
      animate('-----x');

      expectObservable(cold('a#').pipe(auditFrame())).toBe('-#');
    });
  });
});
