import type { Observable, Subscription } from 'rxjs';

/** How long a notice stays, as it was at the last change: it holds no ticking value, so a list is not drawn again for the time */
export interface NoticeTime {
  /** How long it stays in all, in milliseconds; `Infinity` until it is closed */
  readonly total: number;
  /** What was left of it at the last change: when it came, was renewed, held or let go again */
  readonly left: number;
  /** When it goes, as `Date.now()` tells time; `null` while it is held, and when it stays */
  readonly endsAt: number | null;
  /** 1, and one more each time it is renewed: what starts a progress bar over */
  readonly round: number;
}

/** A notice in the list */
export interface Notice<Content> {
  /** Stays the same when the notice is renewed */
  readonly id: number;
  /** What the app made of it */
  readonly content: Content;
  readonly time: NoticeTime;
}

/** What a screen reader reads */
export interface SpokenNotice {
  readonly text: string;
  /** Whether it interrupts what is being read. For errors, and little else. */
  readonly urgent: boolean;
}

/** What the notices of an app are. Only the app knows: the list never looks into them. */
export interface NoticeModel<Input, Content> {
  /** Makes a notice of what the app writes, such as a plain text. Its types are the types of the list. */
  from: (input: Input) => Content;

  /**
   * How long it stays, in milliseconds; `Infinity` until it is closed
   *
   * @default 6 seconds
   */
  lasts?: (content: Content) => number;

  /**
   * What makes two notices the same one: the second renews the first in its place, with its time. Compared as the
   * keys of a `Map`; `null` and `undefined` are like nothing else.
   *
   * @default every notice is another one
   */
  key?: (content: Content) => unknown;

  /**
   * What a screen reader reads: a text, one that is urgent, or `null` for nothing. A renewed notice is read again only
   * when that changes.
   *
   * @default what the list shows
   */
  says?: (content: Content) => string | { readonly text: string; readonly urgent?: boolean } | null;
}

/** Options of `createNotices` */
export interface NoticesOptions<Input, Content> extends NoticeModel<Input, Content> {
  /**
   * How many there are at most. When it is full, the one with the least time left goes, and never the new one.
   *
   * @default 3
   */
  limit?: number;
}

/** Options of {@link Notices.follow} */
export interface FollowNoticesOptions {
  /** With its first value the streams are no longer followed, and their notices go. Without it, they stay for their time. */
  until?: Observable<unknown>;
}

/** The notices of an app: short messages that go by themselves. Its methods work when passed around detached. */
export interface Notices<Input, Content> {
  /** The notices, oldest first: the current ones on subscribe, then every change */
  readonly list$: Observable<readonly Notice<Content>[]>;

  /** What a screen reader has to read from now on; `null` when the model has no `says`, and the list itself is to be read */
  readonly spoken$: Observable<SpokenNotice> | null;

  /** Shows a notice, or renews the one with the same key. */
  show(input: Input): void;

  /**
   * Shows what the streams emit, until they end or the subscription does. An error of one is reported as uncaught and
   * ends that one only.
   */
  follow(streams: Observable<Input> | readonly Observable<Input>[], options?: FollowNoticesOptions): Subscription;

  /** Closes a notice. */
  dismiss(id: number): void;

  /** Closes all of them, e.g. when somebody signs out. */
  clear(): void;

  /**
   * Stops the time of the whole list while `held$` says `true`, also next to others that do. It lets go when `held$`
   * ends or the subscription does. A notice then has some seconds left at least.
   */
  holdWhile(held$: Observable<boolean>): Subscription;
}
