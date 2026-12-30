import { changedParts, type FetcherKeepStep, type FetcherRequest } from './fetcher-keep';

/** What a `fetcherSignal` shows */
export interface FetcherState<Result> {
  /** The answer on screen with the request it belongs to; `null` while `fallback` shows */
  readonly answer: { readonly value: Result; readonly request: FetcherRequest } | null;
  readonly loading: boolean;
  readonly error: Error | null;
  /** Whether `answer` belongs to an earlier request than the latest one */
  readonly stale: boolean;
}

/** What happens to a fetcher */
export type FetcherStep<Result> =
  | { readonly type: 'skipped' }
  | { readonly type: 'started'; readonly request: FetcherRequest }
  | { readonly type: 'answered'; readonly request: FetcherRequest; readonly value: Result }
  | { readonly type: 'failed'; readonly request: FetcherRequest; readonly error: Error };

/** The state before the first request */
export function startOf<Result>(): FetcherState<Result> {
  return { answer: null, loading: true, error: null, stale: false };
}

/** Folds the steps of a fetcher into its state; `keeps` is asked about an answer when a request starts or fails */
export function reduceFetcher<Result>(keeps: (step: FetcherKeepStep<Result>) => boolean) {
  const kept = ({ answer }: FetcherState<Result>, request: FetcherRequest, error: Error | null) => {
    const stays = answer !== null && keeps({ value: answer.value, changed: changedParts(answer.request, request), error });

    return { answer: stays ? answer : null, stale: stays };
  };

  return (state: FetcherState<Result>, step: FetcherStep<Result>): FetcherState<Result> => {
    switch (step.type) {
      case 'skipped':
        return { ...startOf(), loading: false };
      case 'started':
        return { ...state, ...kept(state, step.request, null), loading: true };
      case 'answered':
        return { answer: { value: step.value, request: step.request }, loading: false, error: null, stale: false };
      case 'failed':
        return { ...kept(state, step.request, step.error), loading: false, error: step.error };
    }
  };
}
