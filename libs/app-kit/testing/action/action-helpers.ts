import type { Action, ActionState } from '@telperion/app-kit/action';
import { Subject } from 'rxjs';

/** Lets the pending promise callbacks run */
export const settle = () => new Promise<void>(resolve => setTimeout(resolve));

/** The state right now, read by subscribing */
export function stateOf<Input, Result>({ state }: Action<Input, Result>): ActionState<Input, Result> {
  const states: ActionState<Input, Result>[] = [];

  state.subscribe(value => states.push(value)).unsubscribe();

  return states[0];
}

/** What a stream emits from now on */
export function collect<T>(source: { subscribe(next: (value: T) => void): unknown }): T[] {
  const values: T[] = [];

  source.subscribe(value => values.push(value));

  return values;
}

/** Each call's outcome in words: its value, or the name or message of its error */
export function outcomes(calls: readonly Promise<unknown>[]): Promise<unknown[]> {
  return Promise.all(calls.map(call => call.catch((error: Error) => (error.name === 'Error' ? error.message : error.name))));
}

/** Work whose runs the test ends by hand, and what happened to them */
export function manualWork<Input>() {
  const started: Input[] = [];
  const aborted: Input[] = [];
  const answers = new Map<Input, Subject<string>>();

  return {
    started,
    aborted,
    work: (input: Input, { signal }: { signal: AbortSignal }) => {
      const answer = new Subject<string>();

      started.push(input);
      answers.set(input, answer);
      signal.addEventListener('abort', () => aborted.push(input));

      return answer;
    },
    succeed: (input: Input, value = `${String(input)}!`) => {
      answers.get(input)?.next(value);
      answers.get(input)?.complete();
    },
    fail: (input: Input, message = `no ${String(input)}`) => answers.get(input)?.error(new Error(message)),
  };
}
