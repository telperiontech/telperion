import { type Observable, ReplaySubject, share } from 'rxjs';

/** One subscription to `source` for everybody, kept without subscribers, whose latest value newcomers get; an error lets it start again */
export function replayed<T>(source: Observable<T>): Observable<T> {
  return source.pipe(share({ connector: () => new ReplaySubject<T>(1), resetOnRefCountZero: false, resetOnComplete: false }));
}
