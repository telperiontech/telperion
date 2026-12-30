import { EMPTY, NEVER, of, Subject } from 'rxjs';

import { collect, manualWork, outcomes, settle, stateOf } from '../../testing/action/action-helpers';
import { action } from './action';
import { isActionFailure, isActionSuccess } from './action-result';
import type { ActionInput, ActionResult, ActionValue } from './action.types';

describe('action', () => {
  describe('work', () => {
    it('starts idle', () => {
      expect(stateOf(action(() => EMPTY))).toEqual({ pending: false, inputs: [], value: undefined, error: null, result: null });
    });

    it('does its work at once and keeps the result of a Promise', async () => {
      const double = action((value: number) => Promise.resolve(value * 2));

      double.run(2);
      expect(stateOf(double)).toMatchObject({ pending: true, inputs: [2], value: undefined });
      await settle();

      expect(stateOf(double)).toEqual({ pending: false, inputs: [], value: 4, error: null, result: { input: 2, value: 4 } });
    });

    it('takes the last value of an Observable, and undefined when there is none', () => {
      const count = action((empty: boolean) => (empty ? EMPTY : of(1, 2, 3)));
      const settled = collect(count.settled);

      count.run(false);
      count.run(true);

      expect(settled).toEqual([{ input: false, value: 3 }, { input: true, value: undefined }]);
      expect(settled.map(isActionSuccess)).toEqual([true, true]);
    });

    it.each([
      ['a rejection', () => Promise.reject(new Error('no'))],
      ['a synchronous throw', (): Promise<string> => { throw new Error('no'); }],
    ])('fails on %s', async (_, work) => {
      const save = action(work);
      const settled = collect(save.settled);

      save.run();
      await settle();

      expect(stateOf(save)).toMatchObject({ pending: false, error: new Error('no'), result: { error: new Error('no') } });
      expect(settled.map(isActionFailure)).toEqual([true]);
    });

    it('fails on an Observable error, whatever it is', () => {
      const answer = new Subject<string>();
      const save = action(() => answer);

      save.run();
      answer.error('Database is closed');

      expect(stateOf(save).error).toBe('Database is closed');
    });

    it('does not abort the signal of a run that ended', async () => {
      const signals: AbortSignal[] = [];
      const load = action((fail: boolean, { signal }) => {
        signals.push(signal);

        return fail ? Promise.reject(new Error('no')) : Promise.resolve('ok');
      });

      load.run(false);
      await settle();
      load.run(true);
      await settle();
      load.cancel();

      expect(signals.map(({ aborted }) => aborted)).toEqual([false, false]);
    });
  });

  describe('state', () => {
    it('keeps the value when a later run fails, and forgets the error once a new one starts', () => {
      const { work, succeed, fail } = manualWork<string>();
      const save = action(work);

      save.run('a');
      succeed('a');
      save.run('b');
      fail('b');
      expect(stateOf(save)).toMatchObject({ value: 'a!', error: new Error('no b') });

      save.run('c');
      expect(stateOf(save)).toMatchObject({ value: 'a!', error: null, result: { input: 'b' } });
    });

    it('emits the current state on subscribe, then one state per change', () => {
      const { work, succeed } = manualWork<string>();
      const save = action(work, { strategy: 'switch' });
      const states = collect(save.state);

      save.run('a');
      save.run('b');
      succeed('b');

      expect(states.map(({ pending, inputs }) => [pending, inputs])).toEqual([
        [false, []],
        [true, ['a']],
        [true, ['b']],
        [false, []],
      ]);
    });

    it('does not emit for a call that changes nothing', () => {
      const save = action(manualWork<string>().work);
      const states = collect(save.state);

      save.run('a');
      save.run('b');

      expect(states).toHaveLength(2);
    });

    it('is up to date when the streams emit', () => {
      const { work, succeed } = manualWork<string>();
      const save = action(work);
      const seen: unknown[] = [];

      save.started.subscribe(input => seen.push([input, stateOf(save).pending]));
      save.succeeded.subscribe(value => seen.push([value, stateOf(save).pending, stateOf(save).value]));
      save.run('a');
      succeed('a');

      expect(seen).toEqual([['a', true], ['a!', false, 'a!']]);
    });

    it('forgets the value, the error and the result on reset, and lets the running work go on', () => {
      const { work, succeed } = manualWork<string>();
      const save = action(work);

      save.run('a');
      succeed('a');
      save.run('b');
      save.reset();
      expect(stateOf(save)).toEqual({ pending: true, inputs: ['b'], value: undefined, error: null, result: null });

      succeed('b');
      expect(stateOf(save).value).toBe('b!');
    });
  });

  it('tells each run once in started, succeeded, failed and settled', () => {
    const { work, succeed, fail } = manualWork<string>();
    const save = action(work);
    const seen = [collect(save.started), collect(save.succeeded), collect(save.failed), collect(save.settled)];

    save.run('a');
    succeed('a');
    save.run('b');
    fail('b');

    expect(seen).toEqual([
      ['a', 'b'],
      ['a!'],
      [new Error('no b')],
      [{ input: 'a', value: 'a!' }, { input: 'b', error: new Error('no b') }],
    ]);
  });

  it('tells that a run started before its work does', () => {
    const order: string[] = [];
    const save = action(() => {
      order.push('work');

      return EMPTY;
    });

    save.started.subscribe(() => order.push('started'));
    save.run();

    expect(order).toEqual(['started', 'work']);
  });

  it('works when its methods are passed around detached', async () => {
    const { run, call, cancel, reset, dispose, state } = action((value: number) => of(value));

    run(1);
    await expect(call(2)).resolves.toBe(2);
    [cancel, reset, dispose].forEach(method => method());

    expect(collect(state)).toMatchObject([{ value: undefined }]);
  });

  describe('called while it is telling something', () => {
    it('can run again as it settles', () => {
      const count = action((value: number) => of(value));
      const values = collect(count.succeeded);

      count.succeeded.subscribe(value => value < 3 && count.run(value + 1));
      count.run(1);

      expect(values).toEqual([1, 2, 3]);
    });

    it('does not start work that is cancelled as it starts', () => {
      const { work, aborted } = manualWork<string>();
      const save = action(work);

      save.started.subscribe(save.cancel);
      save.run('a');

      expect(aborted).toEqual(['a']);
      expect(stateOf(save).pending).toBe(false);
    });

    it('can be cancelled and run again in one go', () => {
      const { work, started, succeed } = manualWork<string>();
      const save = action(work);

      save.started.subscribe(input => {
        if (input === 'a') {
          save.cancel();
          save.run('b');
        }
      });
      save.run('a');
      succeed('b');

      expect(started).toEqual(['a', 'b']);
      expect(stateOf(save)).toMatchObject({ pending: false, value: 'b!' });
    });

    it('takes a long queue of work that ends at once', () => {
      const count = action((value: number) => of(value), { strategy: 'concat' });
      const values = collect(count.succeeded);

      count.started.subscribe(value => value < 5000 && count.run(value + 1));
      count.run(1);

      expect(values).toHaveLength(5000);
    });
  });

  describe('runs', () => {
    it('runs its inputs, next to run()', () => {
      const submits = new Subject<string>();
      const save = action((name: string) => of(name.toUpperCase()), { runs: submits });
      const values = collect(save.succeeded);

      submits.next('a');
      save.run('b');

      expect(values).toEqual(['A', 'B']);
    });

    it('goes on once the stream ended', () => {
      const save = action((name: string) => of(name), { runs: of('a') });

      expect(stateOf(save).value).toBe('a');
      save.run('b');
      expect(stateOf(save).value).toBe('b');
    });
  });

  describe('call', () => {
    it('answers with the result or with the error of the work', async () => {
      const double = action((value: number) => (value < 0 ? Promise.reject(new Error('negative')) : Promise.resolve(value * 2)), { strategy: 'merge' });

      await expect(double.call(2)).resolves.toBe(4);
      await expect(double.call(-1)).rejects.toThrow('negative');
    });

    it('answers a void action', async () => {
      await expect(action(() => EMPTY).call()).resolves.toBeUndefined();
    });

    it('rejects, rather than throws, when the key cannot be read', async () => {
      const save = action((name: string) => of(name), { by: () => { throw new Error('no key'); } });

      await expect(save.call('a')).rejects.toThrow('no key');
    });
  });

  it('causes no unhandled rejection with run', async () => {
    const unhandled: unknown[] = [];
    const listen = (error: unknown) => unhandled.push(error);

    process.on('unhandledRejection', listen);

    const save = action((_: string, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
      setTimeout(() => reject(new Error('no')), 1);
    }), { strategy: 'switch' });

    save.run('replaced');
    save.run('failed');
    await new Promise(resolve => setTimeout(resolve, 10));
    save.run('cancelled');
    save.cancel();
    save.dispose();
    save.run('late');
    await new Promise(resolve => setTimeout(resolve, 10));
    process.off('unhandledRejection', listen);

    expect(unhandled).toEqual([]);
  });

  it('gives every caller its own outcome', async () => {
    const save = action((name: string) => (name === 'b' ? Promise.reject(new Error('no b')) : Promise.resolve(name)), { strategy: 'concat' });

    expect(await outcomes([save.call('a'), save.call('b'), save.call('c')])).toEqual(['a', 'no b', 'c']);
  });

  it('knows its types', () => {
    const save = action((name: string) => Promise.resolve(name.length));
    const ping = action(() => NEVER);

    expectTypeOf<ActionInput<typeof save>>().toEqualTypeOf<string>();
    expectTypeOf<ActionValue<typeof save>>().toEqualTypeOf<number>();
    expectTypeOf<ActionInput<typeof save | typeof ping>>().toEqualTypeOf<string | void>();
    expectTypeOf(save.call('a')).toEqualTypeOf<Promise<number>>();
    expectTypeOf(save.settled).toExtend<{ subscribe(next: (result: ActionResult<string, number>) => void): unknown }>();
    expectTypeOf(ping.run).toEqualTypeOf<(input: void) => void>();
  });
});
