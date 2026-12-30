import { seconds } from '@telperion/js-utils/time/seconds';
import { oneByOne } from '@telperion/rx-utils/operators/one-by-one';
import {
  BehaviorSubject,
  distinctUntilChanged,
  EMPTY,
  filter,
  finalize,
  map,
  NEVER,
  type Observable,
  scan,
  Subject,
  Subscription,
  switchMap,
  take,
  takeUntil,
  timer,
} from 'rxjs';

import { type Arrival, type Board, type BoardCommand, emptyBoard, reduceBoard } from './core/notice-board';
import type { NoticeModel, Notices, NoticesOptions, SpokenNotice } from './notices.types';

/**
 * Creates the notices of an app: short messages that go by themselves, such as "Saved". It keeps the list, the time and
 * the order, and draws nothing. What a notice is, is up to the app: `from` makes one of what is written, and the list
 * never looks into it. `messages` is a model that is ready.
 *
 * @example
 * ```ts
 * const notices = createNotices(messages);
 *
 * notices.show('Saved');
 * notices.follow(noticesOf(remove, {
 *   success: ({ input }) => ({ text: `${input.name} removed`, action: { label: 'Undo', run: () => add.run(input) } }),
 *   failure: ({ error }) => ({ kind: 'error', text: describe(error) }),
 * }));
 *
 * notices.list$.subscribe(list => render(list));
 * ```
 *
 * @example A model of your own
 * ```ts
 * const notices = createNotices({
 *   from: (notice: AppNotice) => notice,
 *   lasts: ({ level }) => (level === 'warning' ? seconds(12) : seconds(5)),
 * });
 * ```
 */
export function createNotices<Input, Content>(options: NoticesOptions<Input, Content>): Notices<Input, Content> {
  const { limit = 3 } = options;
  const commands$ = new Subject<BoardCommand<Content>>();
  const board$ = new BehaviorSubject<Board<Content>>(emptyBoard());
  const spoken$ = new Subject<SpokenNotice>();
  const arrivalOf = arrivals(options);
  const put = (input: Input, owner: object | null): void => commands$.next({ type: 'show', arrival: arrivalOf(input, owner) });

  commands$.pipe(
    // One at a time: a subscriber of the list may close a notice while it is told of another one
    oneByOne(),
    scan(reduceBoard<Content>(limit), emptyBoard<Content>()),
  ).subscribe(board$);
  board$.pipe(
    map(({ speak }) => speak),
    filter(speak => speak !== null),
  ).subscribe(spoken$);
  // Armed again by every command, also by an `expire` that came too early
  board$.pipe(switchMap(nextEnd)).subscribe(() => commands$.next({ type: 'expire' }));

  return {
    list$: board$.pipe(
      map(({ entries }) => entries),
      distinctUntilChanged(),
      map(entries => entries.map(({ notice }) => notice)),
    ),
    spoken$: options.says ? spoken$.asObservable() : null,
    show: input => put(input, null),
    follow: (streams, { until = NEVER } = {}) => {
      const owner = {};
      const following = new Subscription();

      [streams].flat().forEach(stream$ => following.add(stream$.pipe(takeUntil(until)).subscribe(input => put(input, owner))));
      following.add(until.pipe(take(1)).subscribe(() => commands$.next({ type: 'leave', owner })));

      return following;
    },
    dismiss: id => commands$.next({ type: 'dismiss', id }),
    clear: () => commands$.next({ type: 'clear' }),
    holdWhile: held$ => {
      const holder = {};
      const hold = (held: boolean) => commands$.next({ type: 'hold', holder, held });

      return held$.pipe(distinctUntilChanged(), finalize(() => hold(false))).subscribe(hold);
    },
  };
}

/** The longest a timer can wait; a notice that stays longer is asked about again */
const LONGEST_TIMER = 2 ** 31 - 1;

/** Emits when the first notice has to go, if one goes at all */
function nextEnd<Content>({ entries }: Board<Content>): Observable<unknown> {
  const ends = entries.flatMap(({ notice }) => notice.time.endsAt ?? []);

  return ends.length ? timer(Math.min(Math.max(Math.min(...ends) - Date.now(), 0), LONGEST_TIMER)) : EMPTY;
}

/** Reads the app's model once for each notice, so that the list knows it in one form */
function arrivals<Input, Content>({
  from,
  lasts = () => seconds(6),
  key = () => null,
  says = () => null,
}: NoticeModel<Input, Content>): (input: Input, owner: object | null) => Arrival<Content> {
  return (input, owner) => {
    const content = from(input);

    return { content, total: lasts(content), key: key(content), owner, spoken: spokenOf(says(content)) };
  };
}

function spokenOf(said: ReturnType<NonNullable<NoticeModel<never, never>['says']>>): SpokenNotice | null {
  return said === null ? null : { urgent: false, ...(typeof said === 'string' ? { text: said } : said) };
}
