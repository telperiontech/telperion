import { from, fromEvent, map, NEVER, type Observable, scan, startWith, Subject, timer } from 'rxjs';

import { collect, manualWork, outcomes, settle, stateOf } from '../../testing/action/action-helpers';
import { action } from './action';

/** What an action is for, each on nothing but the action */
describe('action uses', () => {
  it('reads again on a signal and keeps the old value meanwhile, also when that fails', () => {
    const { work, succeed, fail, aborted } = manualWork<number>();
    const changes = new Subject<void>();
    const list = action(work, { strategy: 'switch', runs: changes.pipe(startWith(null), map((_, at) => at)) });

    expect(stateOf(list)).toMatchObject({ pending: true, value: undefined });
    succeed(0, 'first');

    changes.next();
    expect(stateOf(list)).toMatchObject({ pending: true, value: 'first' });
    fail(1, 'offline');
    expect(stateOf(list)).toMatchObject({ pending: false, value: 'first', error: new Error('offline') });

    // A change during a read makes that read out of date
    changes.next();
    changes.next();
    expect(aborted).toEqual([2]);
    succeed(3, 'second');
    expect(stateOf(list)).toMatchObject({ pending: false, value: 'second', error: null });
  });

  it('loads a list and steps through its pages, one step at a time', () => {
    interface Page { items: string[]; next: number | null }

    const pages = new Map<number, Subject<Page>>([[0, new Subject()], [1, new Subject()]]);
    const load = action((page: number): Observable<Page> => pages.get(page) ?? NEVER);
    const items: string[][] = [];

    load.succeeded.pipe(scan((all, page) => [...all, ...page.items], [] as string[])).subscribe(all => items.push(all));

    const answer = (page: number, value: Page) => {
      pages.get(page)?.next(value);
      pages.get(page)?.complete();
    };

    load.run(0);
    answer(0, { items: ['a', 'b'], next: 1 });

    const more = () => load.run(stateOf(load).value?.next ?? 0);

    // A second press while the next page loads does nothing
    more();
    more();
    expect(stateOf(load).inputs).toEqual([1]);
    answer(1, { items: ['c'], next: null });

    expect(items).toEqual([['a', 'b'], ['a', 'b', 'c']]);
  });

  describe('with a clock', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

    it('cleans up periodically, skips a tick while it runs and survives failures', async () => {
      const durations = [1500, 100, 100];
      const cleanup = action(async (tick: number) => {
        await wait(durations[tick] ?? 100);

        if (tick === 2) throw new Error('database is away');

        return tick;
      }, { runs: timer(0, 1000) });
      const settled = collect(cleanup.settled);

      await vi.advanceTimersByTimeAsync(3500);
      expect(settled).toEqual([
        { input: 0, value: 0 },
        { input: 2, error: new Error('database is away') },
        { input: 3, value: 3 },
      ]);

      cleanup.dispose();
      await vi.advanceTimersByTimeAsync(5000);
      expect(settled).toHaveLength(3);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('saves by itself: at once, then the newest text once the save under way is done', async () => {
      const saved: string[] = [];
      const save = action(async (text: string) => {
        await wait(100);
        saved.push(text);
      }, { strategy: 'trailing' });

      ['h', 'he', 'hel', 'hello'].forEach(save.run);
      await vi.advanceTimersByTimeAsync(100);
      expect(saved).toEqual(['h']);
      expect(stateOf(save)).toMatchObject({ pending: true, inputs: ['hello'] });
      await vi.advanceTimersByTimeAsync(100);

      expect(saved).toEqual(['h', 'hello']);
      expect(stateOf(save).pending).toBe(false);
    });
  });

  it('renews a token once for all who need it', async () => {
    const tokens: string[] = [];
    const renew = action(async () => {
      await settle();
      tokens.push(`token-${tokens.length + 1}`);

      return tokens.at(-1);
    }, { strategy: 'join' });
    const request = async (path: string) => `${path} with ${await renew.call()}`;

    expect(await Promise.all(['/a', '/b', '/c'].map(request))).toEqual(['/a with token-1', '/b with token-1', '/c with token-1']);
    expect(await request('/d')).toBe('/d with token-2');
  });

  it('answers a caller whose work reads the signal', async () => {
    const search = action((_: string, { signal }) => from(fromEvent(signal, 'abort')), { strategy: 'switch' });
    const calls = ['a', 'b'].map(search.call);

    search.cancel();

    expect(await outcomes(calls)).toEqual(['ActionDropped', 'ActionDropped']);
  });
});
