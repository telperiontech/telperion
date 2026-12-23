import { EMPTY, map, merge, Observable } from "rxjs";

import { subscribe } from "../utils/time/ticker";
import { onDeadline } from "./deadline";

/** How often a live duration updates, in ms. */
const TICK = 1000;
/** Ticks of the clock shared with `<tp-date>`, paused while the document is hidden. */
const ticks$ = new Observable<void>(subscriber => subscribe(TICK, () => subscriber.next()));
/** The moment `at` itself, between two ticks and in hidden tabs too. */
const moment$ = (at: number) =>
  new Observable<void>(subscriber =>
    onDeadline(at, () => {
      subscriber.next();
      subscriber.complete();
    }),
  );

/**
 * The current time (epoch ms) whenever a duration that changes until `end`
 * has to be shown anew: every second and at `end`. `Infinity` for one without
 * an end, `undefined` for one that does not change.
 */
export function clock(end: number | undefined): Observable<number> {
  if (end === undefined) return EMPTY;

  return merge(ticks$, Number.isFinite(end) ? moment$(end) : EMPTY).pipe(map(() => Date.now()));
}
