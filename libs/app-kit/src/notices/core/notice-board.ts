import type { Notice, SpokenNotice } from '../notices.types';
import { NoticeClock } from './notice-clock';

/** A notice, and what the list knows about it */
export interface BoardEntry<Content> {
  readonly notice: Notice<Content>;
  readonly key: unknown;
  /** Who showed it last: one `follow()`, or nobody */
  readonly owner: object | null;
  readonly spoken: SpokenNotice | null;
}

/** A notice on its way to the list */
export interface Arrival<Content> extends Omit<BoardEntry<Content>, 'notice'> {
  readonly content: Content;
  readonly total: number;
}

/** What can happen to the list */
export type BoardCommand<Content> =
  | { readonly type: 'show'; readonly arrival: Arrival<Content> }
  | { readonly type: 'dismiss'; readonly id: number }
  | { readonly type: 'leave'; readonly owner: object }
  | { readonly type: 'hold'; readonly holder: object; readonly held: boolean }
  | { readonly type: 'expire' }
  | { readonly type: 'clear' };

/** The list, and what is to be read after the last command */
export interface Board<Content> {
  readonly entries: readonly BoardEntry<Content>[];
  readonly holders: ReadonlySet<object>;
  readonly lastId: number;
  readonly speak: SpokenNotice | null;
}

export function emptyBoard<Content>(): Board<Content> {
  return { entries: [], holders: new Set(), lastId: 0, speak: null };
}

/** The list after a command that comes `now` */
export function reduceBoard<Content>(limit: number) {
  return (board: Board<Content>, command: BoardCommand<Content>): Board<Content> => {
    const now = Date.now();
    const keep = (stays: (entry: BoardEntry<Content>) => boolean): Board<Content> => ({
      ...board,
      entries: board.entries.every(stays) ? board.entries : board.entries.filter(stays),
      speak: null,
    });

    switch (command.type) {
      case 'show':
        return show(board, command.arrival, limit, now);
      case 'hold':
        return hold(board, command.holder, command.held, now);
      case 'dismiss':
        return keep(({ notice }) => notice.id !== command.id);
      case 'leave':
        return keep(({ owner }) => owner !== command.owner);
      case 'expire':
        return keep(({ notice: { time } }) => NoticeClock.left(time, now) > 0);
      case 'clear':
        return keep(() => false);
    }
  };
}

function show<Content>(board: Board<Content>, { content, total, ...facts }: Arrival<Content>, limit: number, now: number): Board<Content> {
  const same = board.entries.find(({ key }) => key !== null && key !== undefined && Object.is(key, facts.key));
  const id = same?.notice.id ?? board.lastId + 1;
  const time = NoticeClock.start(total, (same?.notice.time.round ?? 0) + 1, board.holders.size > 0, now);
  const entry: BoardEntry<Content> = { ...facts, notice: { id, content, time } };
  const said = same?.spoken;

  return {
    ...board,
    entries: same ? board.entries.map(other => (other === same ? entry : other)) : [...withRoom(board.entries, limit, now), entry],
    lastId: Math.max(board.lastId, id),
    speak: said?.text === facts.spoken?.text && said?.urgent === facts.spoken?.urgent ? null : facts.spoken,
  };
}

/** The entries with room for one more: those with the least time left go, the older one of two that have the same */
function withRoom<Content>(entries: readonly BoardEntry<Content>[], limit: number, now: number): readonly BoardEntry<Content>[] {
  const left = ({ notice }: BoardEntry<Content>) => NoticeClock.left(notice.time, now);
  const leaving = new Set([...entries]
    // `Infinity - Infinity` is no order
    .sort((a, b) => (left(a) === left(b) ? 0 : left(a) - left(b)))
    .slice(0, Math.max(entries.length - Math.max(limit, 1) + 1, 0)));

  return entries.filter(entry => !leaving.has(entry));
}

/** Time stops with the first holder and goes on after the last one */
function hold<Content>(board: Board<Content>, holder: object, held: boolean, now: number): Board<Content> {
  const holders = new Set([...board.holders].filter(other => other !== holder).concat(held ? [holder] : []));
  const turns = holders.size > 0 !== board.holders.size > 0;
  const change = holders.size > 0 ? NoticeClock.hold : NoticeClock.release;

  return {
    ...board,
    holders,
    entries: turns
      ? board.entries.map(entry => ({ ...entry, notice: { ...entry.notice, time: change(entry.notice.time, now) } }))
      : board.entries,
    speak: null,
  };
}
