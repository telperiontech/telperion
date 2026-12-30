import { BehaviorSubject, config, NEVER, of, Subject, throwError } from 'rxjs';

import { createNotices, type Notice, type Notices } from '.';

interface Note {
  readonly text: string;
  readonly lasts?: number;
  readonly key?: string;
}

const plain = {
  from: (input: string | Note): Note => (typeof input === 'string' ? { text: input } : input),
  lasts: ({ lasts = 6000 }: Note) => lasts,
};

/** The list right now */
function listOf<Content>({ list$ }: Notices<never, Content>): readonly Notice<Content>[] {
  const lists: (readonly Notice<Content>[])[] = [];

  list$.subscribe(list => lists.push(list)).unsubscribe();

  return lists[0];
}

const texts = (notices: Notices<never, Note>) => listOf(notices).map(({ content }) => content.text);

describe('createNotices', () => {
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  it('shows notices in the order they came, each for its time', () => {
    const notices = createNotices(plain);

    expect(texts(notices)).toEqual([]);
    notices.show('a');
    vi.advanceTimersByTime(2000);
    notices.show({ text: 'b', lasts: 1000 });
    expect(texts(notices)).toEqual(['a', 'b']);
    vi.advanceTimersByTime(1000);
    expect(texts(notices)).toEqual(['a']);
    vi.advanceTimersByTime(2999);
    expect(texts(notices)).toEqual(['a']);
    vi.advanceTimersByTime(1);
    expect(texts(notices)).toEqual([]);
  });

  it('stays for 6 seconds without `lasts`', () => {
    const notices = createNotices({ from: (text: string) => ({ text }) });

    notices.show('a');
    vi.advanceTimersByTime(5999);
    expect(texts(notices)).toEqual(['a']);
    vi.advanceTimersByTime(1);
    expect(texts(notices)).toEqual([]);
  });

  it('keeps what stays until it is dismissed, and what stays longer than a timer can wait', () => {
    const notices = createNotices(plain);
    const month = 30 * 24 * 3600 * 1000;

    notices.show({ text: 'stays', lasts: Infinity });
    notices.show({ text: 'a month', lasts: month });
    vi.advanceTimersByTime(month - 1);
    expect(texts(notices)).toEqual(['stays', 'a month']);
    vi.advanceTimersByTime(1);
    expect(texts(notices)).toEqual(['stays']);
    notices.dismiss(listOf(notices)[0].id);
    expect(texts(notices)).toEqual([]);
  });

  it('clears', () => {
    const notices = createNotices(plain);

    notices.show('a');
    notices.show('b');
    notices.clear();
    expect(texts(notices)).toEqual([]);
  });

  it('gives a late subscriber the current list, and tells nobody of a command that changes nothing', () => {
    const notices = createNotices(plain);
    const seen = vi.fn();

    notices.show('a');
    notices.list$.subscribe(seen);
    notices.dismiss(99);
    expect(seen).toHaveBeenCalledOnce();
  });

  it('lets a subscriber act on the list while it is told of it', () => {
    const notices = createNotices(plain);
    const seen: string[][] = [];

    notices.list$.subscribe(list => list.filter(({ content }) => content.text === 'bad').forEach(({ id }) => notices.dismiss(id)));
    notices.list$.subscribe(list => seen.push(list.map(({ content }) => content.text)));
    notices.show('bad');
    expect(seen).toEqual([[], ['bad'], []]);
  });

  describe('when it is full', () => {
    it('drops the one with the least time left, never the new one', () => {
      const notices = createNotices({ ...plain, limit: 3 });

      notices.show({ text: 'error', lasts: Infinity });
      notices.show({ text: 'long', lasts: 9000 });
      notices.show({ text: 'short', lasts: 3000 });
      notices.show({ text: 'new', lasts: 1000 });
      expect(texts(notices)).toEqual(['error', 'long', 'new']);
    });

    it('drops the oldest of those that stay', () => {
      const notices = createNotices({ ...plain, limit: 2 });

      ['1', '2', '3'].forEach(text => notices.show({ text, lasts: Infinity }));
      expect(texts(notices)).toEqual(['2', '3']);
    });

    it('replaces with a limit of 1', () => {
      const notices = createNotices({ ...plain, limit: 1 });

      notices.show({ text: 'a', lasts: Infinity });
      notices.show('b');
      expect(texts(notices)).toEqual(['b']);
    });

    it('has room for 3 without a limit', () => {
      const notices = createNotices(plain);

      ['1', '2', '3', '4'].forEach(notices.show);
      expect(texts(notices)).toEqual(['2', '3', '4']);
    });
  });

  it('renews the notice with the same key in its place, with its time', () => {
    const notices = createNotices({ ...plain, key: ({ key }: Note) => key });

    notices.show({ text: 'Uploading', key: 'upload' });
    notices.show('other');

    const [{ id }] = listOf(notices);

    vi.advanceTimersByTime(5000);
    notices.show({ text: 'Uploaded', key: 'upload' });
    expect(listOf(notices)[0]).toEqual({ id, content: { text: 'Uploaded', key: 'upload' }, time: { total: 6000, left: 6000, endsAt: 11000, round: 2 } });
    vi.advanceTimersByTime(1000);
    expect(texts(notices)).toEqual(['Uploaded']);
    notices.show('no key');
    notices.show('no key');
    expect(texts(notices)).toEqual(['Uploaded', 'no key', 'no key']);
  });

  describe('holdWhile', () => {
    it('stops the time of the whole list and goes on where it was', () => {
      const notices = createNotices(plain);
      const held$ = new BehaviorSubject(false);

      notices.holdWhile(held$);
      notices.show('a');
      vi.advanceTimersByTime(2000);
      held$.next(true);
      expect(listOf(notices)[0].time).toEqual({ total: 6000, left: 4000, endsAt: null, round: 1 });
      notices.show('came while it was held');
      vi.advanceTimersByTime(60_000);
      expect(texts(notices)).toEqual(['a', 'came while it was held']);
      held$.next(false);
      expect(listOf(notices).map(({ time }) => time.endsAt)).toEqual([66_000, 68_000]);
      vi.advanceTimersByTime(4000);
      expect(texts(notices)).toEqual(['came while it was held']);
    });

    it('leaves 2 seconds at least, but never more than the notice had', () => {
      const notices = createNotices(plain);
      const held$ = new BehaviorSubject(false);

      notices.holdWhile(held$);
      notices.show('a');
      vi.advanceTimersByTime(5500);
      notices.show({ text: 'short', lasts: 1000 });
      vi.advanceTimersByTime(400);
      held$.next(true);
      held$.next(false);
      expect(listOf(notices).map(({ time }) => time.left)).toEqual([2000, 1000]);
    });

    it('holds as long as anybody does, and lets go of one that ends or is unsubscribed', () => {
      const notices = createNotices(plain);
      const ends$ = new BehaviorSubject(true);
      const held = () => listOf(notices)[0].time.endsAt === null;

      notices.show('a');
      notices.holdWhile(ends$);

      const other = notices.holdWhile(NEVER);
      const third = notices.holdWhile(new BehaviorSubject(true));

      expect(held()).toBe(true);
      ends$.complete();
      expect(held()).toBe(true);
      third.unsubscribe();
      expect(held()).toBe(false);
      other.unsubscribe();
    });

    it('keeps what stays as it is', () => {
      const notices = createNotices(plain);

      notices.show({ text: 'stays', lasts: Infinity });
      notices.holdWhile(of(true));
      expect(listOf(notices)[0].time).toEqual({ total: Infinity, left: Infinity, endsAt: null, round: 1 });
    });
  });

  describe('follow', () => {
    it('shows what one stream or several emit, until it is unsubscribed', () => {
      const notices = createNotices(plain);
      const [a$, b$] = [new Subject<string>(), new Subject<string>()];
      const following = notices.follow([a$, b$]);

      notices.follow(of('one'));
      a$.next('a');
      b$.next('b');
      expect(texts(notices)).toEqual(['one', 'a', 'b']);
      following.unsubscribe();
      a$.next('late');
      expect(a$.observed || b$.observed).toBe(false);
      expect(texts(notices)).toEqual(['one', 'a', 'b']);
    });

    it('takes its notices along with `until`, and no others', () => {
      const notices = createNotices(plain);
      const [a$, gone$] = [new Subject<string>(), new Subject<void>()];

      notices.show('mine');
      notices.follow(a$, { until: gone$ });
      a$.next('a');
      gone$.next();
      expect(texts(notices)).toEqual(['mine']);
      expect(a$.observed || gone$.observed).toBe(false);
    });

    it('goes on with the others when one fails, and reports the error', () => {
      const reported = vi.fn();

      config.onUnhandledError = reported;

      const notices = createNotices(plain);
      const a$ = new Subject<string>();

      notices.follow([throwError(() => new Error('broken')), a$]);
      a$.next('a');
      vi.runAllTicks();
      vi.advanceTimersByTime(0);
      config.onUnhandledError = null;
      expect(texts(notices)).toEqual(['a']);
      expect(reported).toHaveBeenCalledExactlyOnceWith(new Error('broken'));
    });
  });

  describe('spoken$', () => {
    it('is null when the model says nothing about it', () => {
      expect(createNotices(plain).spoken$).toBeNull();
    });

    it('tells what is to be read, once, and again only when a renewed notice says something else', () => {
      const notices = createNotices({
        ...plain,
        key: ({ key }: Note) => key,
        says: ({ text }: Note) => (text === 'silent' ? null : text === 'late' ? { text: 'Late', urgent: true } : text),
      });
      const spoken: unknown[] = [];

      notices.spoken$?.subscribe(value => spoken.push(value));
      notices.show({ text: 'Saved', key: 'k' });
      notices.show({ text: 'Saved', key: 'k' });
      notices.show('silent');
      notices.show({ text: 'late', key: 'k' });
      notices.holdWhile(of(true));
      notices.show({ text: 'other', key: 'k' });
      expect(spoken).toEqual([
        { text: 'Saved', urgent: false },
        { text: 'Late', urgent: true },
        { text: 'other', urgent: false },
      ]);
    });
  });
});
