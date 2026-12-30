import { createEnvironmentInjector, EnvironmentInjector, Injector } from '@angular/core';
import { config, filter, Subject, take } from 'rxjs';

import { actionSignal } from './action-signal';
import type { ActionStrategy } from './action-signal.types';

/** Lets promises settle. */
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('actionSignal on @telperion/app-kit/action', () => {
  let injector: EnvironmentInjector;

  beforeEach(() => {
    injector = createEnvironmentInjector([], Injector.NULL as EnvironmentInjector);
  });

  afterEach(() => injector.destroyed || injector.destroy());

  /** An action whose runs each end with the first answer meant for them, when the test sends it */
  function controlled(strategy: ActionStrategy) {
    const answers = new Subject<string>();
    const sent: string[] = [];
    const save = actionSignal({
      strategy,
      request: (input: string) => {
        sent.push(input);

        return answers.pipe(filter(answer => answer.startsWith(input)), take(1));
      },
    }, injector);

    return { answers, save, sent };
  }

  it('keeps only the newest waiting run with trailing', () => {
    const { answers, save, sent } = controlled('trailing');

    save.run('a');
    save.run('b');
    save.run('c');
    expect(sent).toEqual(['a']);
    expect(save.inputs()).toEqual(['a']);

    answers.next('a!');
    expect(sent).toEqual(['a', 'c']);
    expect(save.inputs()).toEqual(['c']);
    expect(save()).toBe('a!');

    answers.next('c!');
    expect(save()).toBe('c!');
    expect(save.pending()).toBe(false);
  });

  it('shares the run in flight with join, and runs again once it settled', () => {
    const { answers, save, sent } = controlled('join');
    const settled: unknown[] = [];
    save.settled.subscribe(result => settled.push(result));

    save.run('a');
    save.run('b');
    expect(sent).toEqual(['a']);
    expect(save.inputs()).toEqual(['a']);

    answers.next('a!');
    expect(settled).toEqual([{ input: 'a', value: 'a!' }]);
    expect(save.pending()).toBe(false);

    save.run('b');
    expect(sent).toEqual(['a', 'b']);
  });

  it('aborts the signal of a replaced run and of one whose injector is destroyed', async () => {
    const signals: AbortSignal[] = [];
    const search = actionSignal({
      strategy: 'switch',
      request: (_: string, { signal }) => {
        signals.push(signal);

        return new Promise<string>(() => undefined);
      },
    }, injector);

    search.run('a');
    search.run('ab');
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false]);

    injector.destroy();
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, true]);
    expect(search.pending()).toBe(false);
  });

  it('has a message for a run that failed without an error', async () => {
    const save = actionSignal({ request: (_: void) => Promise.reject(null), fallback: 'Something went wrong.' }, injector);

    save.run();
    expect(save.message()).toBeNull();
    await settle();

    expect(save.error()).toBeNull();
    expect(save.message()).toBe('Something went wrong.');

    save.run();
    expect(save.message()).toBeNull();
    await settle();

    save.reset();
    expect(save.message()).toBeNull();
  });

  it('reports an error of runs as uncaught and goes on working', async () => {
    const uncaught: unknown[] = [];
    const submits = new Subject<string>();
    const save = actionSignal({ runs: submits, request: (name: string) => Promise.resolve(name.toUpperCase()) }, injector);

    config.onUnhandledError = error => uncaught.push(error);
    submits.error('broken');
    await settle();
    config.onUnhandledError = null;

    expect(uncaught).toEqual(['broken']);

    save.run('a');
    await settle();
    expect(save()).toBe('A');
  });
});
