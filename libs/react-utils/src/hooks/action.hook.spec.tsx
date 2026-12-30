import type { ActionOptions, ActionWork } from '@telperion/app-kit/action';
import { ActionDropped } from '@telperion/app-kit/action';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { StrictMode, useEffect } from 'react';
import { NEVER, of, Subject } from 'rxjs';

import { useAction } from './action.hook';

type Work = ActionWork<string, string>;
type Options = ActionOptions<string, string>;

/** Work whose runs the test ends by hand */
function manualWork() {
  const answers = new Map<string, Subject<string>>();
  const work = jest.fn<Subject<string>, Parameters<Work>>((input) => {
    const answer = new Subject<string>();
    answers.set(input, answer);

    return answer;
  });

  return {
    work,
    inputs: () => work.mock.calls.map(([input]) => input),
    signalOf: (run: number) => work.mock.calls[run][1].signal,
    succeed: (input: string, value = `${input}!`) => act(() => {
      answers.get(input)?.next(value);
      answers.get(input)?.complete();
    }),
    fail: (input: string) => act(() => answers.get(input)?.error(new Error(`no ${input}`))),
  };
}

describe.each([
  { mode: 'plain', reactStrictMode: false },
  { mode: 'StrictMode', reactStrictMode: true },
])('useAction ($mode)', ({ reactStrictMode }) => {
  const setup = (work: Work, options?: Options) => renderHook(
    (props: { work: Work; options?: Options }) => useAction(props.work, props.options),
    { initialProps: { work, options } as { work: Work; options?: Options }, wrapper: reactStrictMode ? StrictMode : undefined },
  );

  afterEach(cleanup);

  it('is idle until it is run', () => {
    const { work } = manualWork();
    const { result } = setup(work);

    expect(result.current).toMatchObject({ pending: false, inputs: [], value: undefined, error: null, result: null });
    expect(work).not.toHaveBeenCalled();
  });

  it('follows a run to its result', () => {
    const { work, succeed } = manualWork();
    const { result } = setup(work);

    act(() => result.current.run('a'));
    expect(result.current).toMatchObject({ pending: true, inputs: ['a'] });

    succeed('a');
    expect(result.current).toMatchObject({ pending: false, inputs: [], value: 'a!', result: { input: 'a', value: 'a!' } });
  });

  it('takes work that returns a Promise', async () => {
    const { result } = setup(async (input) => `${input}!`);

    await act(async () => result.current.run('a'));

    expect(result.current).toMatchObject({ pending: false, value: 'a!' });
  });

  it('ignores the second press of a double press', () => {
    const { work, inputs, succeed } = manualWork();
    const { result } = setup(work);

    act(() => {
      result.current.run('a');
      result.current.run('b');
    });
    succeed('a');

    expect(inputs()).toEqual(['a']);
    expect(result.current.value).toBe('a!');
  });

  it('shows a failure, and clears it once the next run starts', () => {
    const { work, succeed, fail } = manualWork();
    const { result } = setup(work);

    act(() => result.current.run('a'));
    fail('a');
    expect(result.current).toMatchObject({ pending: false, error: new Error('no a') });

    act(() => result.current.run('b'));
    expect(result.current).toMatchObject({ pending: true, error: null });

    succeed('b');
    expect(result.current).toMatchObject({ value: 'b!', error: null });
  });

  it('keeps the strategy of the first render', () => {
    const { work, inputs } = manualWork();
    const { result, rerender } = setup(work, { strategy: 'merge' });

    rerender({ work, options: { strategy: 'exhaust' } });
    act(() => ['a', 'b'].forEach(result.current.run));

    expect(inputs()).toEqual(['a', 'b']);
    expect(result.current.inputs).toEqual(['a', 'b']);
  });

  it('does the work of the latest render', () => {
    const { result, rerender } = setup((input) => of(`${input} of team 1`));

    rerender({ work: (input) => of(`${input} of team 2`) });
    act(() => result.current.run('a'));

    expect(result.current.value).toBe('a of team 2');
  });

  it('asks the latest render for the key and for what follows a success', () => {
    const { work, inputs, succeed } = manualWork();
    const earlier = jest.fn(() => NEVER);
    const later = jest.fn(() => of(null));
    const { result, rerender } = setup(work, { after: earlier });

    rerender({ work, options: { by: (input) => input, after: later } });
    act(() => ['a', 'b', 'a'].forEach(result.current.run));
    expect(inputs()).toEqual(['a', 'b']);

    succeed('a');
    expect(later.mock.calls).toEqual([['a!', 'a']]);
    expect(earlier).not.toHaveBeenCalled();
  });

  it('does the work of the render whose effect started it', () => {
    const Autosave = ({ team }: { team: number }) => {
      const save = useAction(() => of(`team ${team}`));
      const { run } = save;

      useEffect(() => run(), [run, team]);

      return <p>{save.value as string}</p>;
    };
    const page = (team: number) => (reactStrictMode ? <StrictMode><Autosave team={team} /></StrictMode> : <Autosave team={team} />);
    const { container, rerender } = render(page(1));
    expect(container.textContent).toBe('team 1');

    rerender(page(2));
    expect(container.textContent).toBe('team 2');
  });

  it('settles only after `after`', () => {
    const after$ = new Subject<void>();
    const { result } = setup((input) => of(input), { after: () => after$ });

    act(() => result.current.run('a'));
    expect(result.current).toMatchObject({ pending: true, value: undefined });

    act(() => after$.complete());
    expect(result.current).toMatchObject({ pending: false, value: 'a' });
  });

  it('keeps its methods and streams, and the returned object until something changes', () => {
    const { work } = manualWork();
    const { result, rerender } = setup(work);
    const first = result.current;
    const { run, call, cancel, reset, started, succeeded, failed, settled } = first;

    rerender({ work: manualWork().work });
    expect(result.current).toBe(first);

    act(() => run('a'));
    expect(result.current).not.toBe(first);

    const again = result.current;
    expect([again.run, again.call, again.cancel, again.reset, again.started, again.succeeded, again.failed, again.settled])
      .toEqual([run, call, cancel, reset, started, succeeded, failed, settled]);
  });

  it('cancels and resets detached', () => {
    const { work, signalOf, succeed } = manualWork();
    const { result } = setup(work);
    const { run, cancel, reset } = result.current;

    act(() => run('a'));
    act(() => cancel());
    expect(signalOf(0).aborted).toBe(true);
    expect(result.current).toMatchObject({ pending: false, result: null });

    act(() => run('b'));
    succeed('b');
    act(() => reset());
    expect(result.current).toMatchObject({ value: undefined, result: null });
  });

  it('answers call(), and drops the one the strategy ignores', async () => {
    const { work, succeed } = manualWork();
    const { result } = setup(work);
    const calls: Promise<unknown>[] = [];

    act(() => {
      calls.push(result.current.call('a'), result.current.call('b').catch((error) => error));
    });
    succeed('a');

    await expect(calls[0]).resolves.toBe('a!');
    await expect(calls[1]).resolves.toBeInstanceOf(ActionDropped);
  });

  it('tells its streams what happens', () => {
    const { work, succeed, fail } = manualWork();
    const { result } = setup(work);
    const told: unknown[] = [];
    const { started, succeeded, failed, settled } = result.current;

    started.subscribe((input) => told.push(['started', input]));
    succeeded.subscribe((value) => told.push(['succeeded', value]));
    failed.subscribe((error) => told.push(['failed', (error as Error).message]));
    settled.subscribe(({ input }) => told.push(['settled', input]));

    act(() => result.current.run('a'));
    succeed('a');
    act(() => result.current.run('b'));
    fail('b');

    expect(told).toEqual([
      ['started', 'a'], ['succeeded', 'a!'], ['settled', 'a'],
      ['started', 'b'], ['failed', 'no b'], ['settled', 'b'],
    ]);
  });

  describe('when the component unmounts', () => {
    it('stops the work and drops the pending call', async () => {
      const { work, signalOf } = manualWork();
      const { result, unmount } = setup(work);
      const answers: Promise<unknown>[] = [];

      act(() => {
        answers.push(result.current.call('a').catch((error) => error));
      });
      unmount();

      expect(signalOf(0).aborted).toBe(true);
      expect(work.mock.results[0].value.observed).toBe(false);
      await expect(answers[0]).resolves.toBeInstanceOf(ActionDropped);
    });

    it('drops the outcome of a Promise that does not listen to the signal', async () => {
      const answer = { resolve: (_: string) => void 0 as void };
      const after = jest.fn();
      const settled = jest.fn();
      const { result, unmount } = setup(() => new Promise<string>((resolve) => { answer.resolve = resolve; }), { after });

      result.current.settled.subscribe(settled);
      act(() => result.current.run('a'));
      unmount();
      await act(async () => answer.resolve('late'));

      expect(after).not.toHaveBeenCalled();
      expect(settled).not.toHaveBeenCalled();
    });

    it('lets `after` finish once the work succeeded', () => {
      const after$ = new Subject<void>();
      const succeeded = jest.fn();
      const { result, unmount } = setup((input) => of(input), { after: () => after$ });

      result.current.succeeded.subscribe(succeeded);
      act(() => result.current.run('a'));
      unmount();
      expect(after$.observed).toBe(true);

      after$.complete();
      expect(succeeded).toHaveBeenCalledWith('a');
    });
  });

  describe('runs', () => {
    it('is followed while the component is mounted', () => {
      const { work, inputs } = manualWork();
      const runs = new Subject<string>();
      const { unmount } = setup(work, { runs });

      act(() => runs.next('a'));
      expect(inputs()).toEqual(['a']);

      unmount();
      expect(runs.observed).toBe(false);
    });

    it('is followed anew when it changes, without stopping the run going on', () => {
      const { work, inputs, signalOf, succeed } = manualWork();
      const [first, second] = [new Subject<string>(), new Subject<string>()];
      const { result, rerender } = setup(work, { runs: first });

      act(() => first.next('a'));
      rerender({ work, options: { runs: second } });
      expect(first.observed).toBe(false);
      expect(signalOf(0).aborted).toBe(false);

      succeed('a');
      act(() => second.next('b'));
      expect(inputs()).toEqual(['a', 'b']);
      expect(result.current.value).toBe('a!');
    });
  });
});
