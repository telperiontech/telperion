import { type Observable, of, Subject } from 'rxjs';

import { collect, manualWork, outcomes, settle, stateOf } from '../../testing/action/action-helpers';
import { action } from './action';
import { ActionDropped } from './action-dropped';

describe('after', () => {
  it('keeps the run pending until it is done, then settles', async () => {
    const reload = new Subject<void>();
    const after = vi.fn((): Observable<void> => reload);
    const add = action((id: string) => of(`${id}!`), { after });
    const settled = collect(add.settled);
    const call = add.call('a');

    reload.next();
    expect(after.mock.calls).toEqual([['a!', 'a']]);
    expect(stateOf(add)).toMatchObject({ pending: true, value: undefined });
    expect(settled).toEqual([]);

    reload.complete();
    expect(stateOf(add)).toMatchObject({ pending: false, value: 'a!' });
    await expect(call).resolves.toBe('a!');
  });

  it('follows successes only', () => {
    const { work, fail } = manualWork<string>();
    const after = vi.fn();
    const add = action(work, { after });

    add.run('a');
    fail('a');

    expect(after).not.toHaveBeenCalled();
  });

  it.each([
    ['rejects', () => Promise.reject(new Error('reload'))],
    ['throws', () => { throw new Error('reload'); }],
  ])('does not fail the run when it %s', async (_, after) => {
    const add = action((id: string) => of(id), { after });

    await expect(add.call('a')).resolves.toBe('a');
    expect(stateOf(add)).toMatchObject({ error: null, value: 'a' });
  });

  it('counts as part of the run for the strategy', () => {
    const reload = new Subject<void>();
    const add = action((id: string) => of(id), { after: () => reload });
    const started = collect(add.started);

    add.run('a');
    add.run('b');

    expect(started).toEqual(['a']);
  });

  it('is left behind by a run that replaces its own', async () => {
    const reload = new Subject<void>();
    const add = action((id: string) => of(id), { strategy: 'switch', after: (_, id) => (id === 'a' ? reload : of(null)) });
    const calls = [add.call('a'), add.call('b')];

    expect(reload.observed).toBe(false);
    expect(await outcomes(calls)).toEqual(['ActionDropped', 'b']);
  });

  it.each(['cancel', 'dispose'] as const)('is still done, and the run settles, after %s()', async method => {
    const reload = new Subject<void>();
    const { work, succeed, started } = manualWork<string>();
    const remove = action(work, { strategy: 'concat', after: () => reload });
    const succeeded = collect(remove.succeeded);
    const calls = ['a', 'waiting'].map(remove.call);

    succeed('a');
    remove[method]();
    expect(stateOf(remove).inputs).toEqual(['a']);
    reload.complete();

    expect(succeeded).toEqual(['a!']);
    expect(started).toEqual(['a']);
    expect(await outcomes(calls)).toEqual(['a!', 'ActionDropped']);
  });

  it('answers those who joined, also after cancel()', async () => {
    const reload = new Subject<void>();
    const renew = action((id: string) => of(id), { strategy: 'join', after: () => reload });
    const calls = ['a', 'b'].map(renew.call);

    renew.cancel();
    reload.complete();

    expect(await outcomes(calls)).toEqual(['a', 'a']);
  });
});

describe('cancel', () => {
  it('aborts the work without an outcome and keeps the last value', async () => {
    const { work, succeed, aborted } = manualWork<string>();
    const save = action(work);
    const settled = collect(save.settled);

    save.run('a');
    succeed('a');

    const call = save.call('b');

    save.cancel();
    succeed('b');

    await expect(call).rejects.toBeInstanceOf(ActionDropped);
    expect(aborted).toEqual(['b']);
    expect(settled).toHaveLength(1);
    expect(stateOf(save)).toEqual({ pending: false, inputs: [], value: 'a!', error: null, result: { input: 'a', value: 'a!' } });
  });

  it('works from within the work', async () => {
    const signals: AbortSignal[] = [];
    const save = action((_: void, { signal }): Promise<string> => {
      signals.push(signal);
      save.cancel();

      return Promise.resolve('done');
    });

    await expect(save.call()).rejects.toBeInstanceOf(ActionDropped);
    expect(signals[0].aborted).toBe(true);
  });
});

describe('dispose', () => {
  it('cancels the work, completes the streams and stops following runs', () => {
    const { work, aborted } = manualWork<string>();
    const submits = new Subject<string>();
    const save = action(work, { runs: submits });
    const complete = vi.fn();

    [save.state, save.started, save.succeeded, save.failed, save.settled].forEach((stream: Observable<unknown>) => stream.subscribe({ complete }));
    submits.next('a');
    save.dispose();

    expect(aborted).toEqual(['a']);
    expect(complete).toHaveBeenCalledTimes(5);
    expect(submits.observed).toBe(false);
  });

  it('completes the streams only once the last run settled', () => {
    const reload = new Subject<void>();
    const save = action((id: string) => of(id), { after: () => reload });
    const complete = vi.fn();

    save.settled.subscribe({ complete });
    save.run('a');
    save.dispose();
    expect(complete).not.toHaveBeenCalled();
    reload.complete();

    expect(complete).toHaveBeenCalledOnce();
  });

  it('drops later calls, also a second time', async () => {
    const { work, started } = manualWork<string>();
    const save = action(work);

    save.dispose();
    save.dispose();
    save.run('a');

    await expect(save.call('b')).rejects.toBeInstanceOf(ActionDropped);
    expect(started).toEqual([]);
  });

  it('drops calls made while the last run settles', async () => {
    const reload = new Subject<void>();
    const save = action((id: string) => of(id), { strategy: 'concat', after: () => reload });
    const first = save.call('a');

    save.dispose();

    const late = save.call('b');

    reload.complete();

    expect(await outcomes([first, late])).toEqual(['a', 'ActionDropped']);
  });

  it('still gives the last state to late subscribers', async () => {
    const save = action((id: string) => Promise.resolve(id));
    const complete = vi.fn();

    save.run('a');
    await settle();
    save.dispose();
    save.settled.subscribe({ complete });

    expect(stateOf(save).value).toBe('a');
    expect(complete).toHaveBeenCalledOnce();
  });
});
