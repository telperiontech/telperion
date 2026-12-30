import type { NoticeTime } from '../notices.types';

/** The time of a notice, which runs or is held */
export class NoticeClock {
  /** What is left at least once the list is let go: a notice must not go the moment the pointer leaves it */
  static readonly GRACE = 2000;

  static start(total: number, round: number, held: boolean, now: number): NoticeTime {
    return NoticeClock.#with({ total, round }, total, held, now);
  }

  static hold(time: NoticeTime, now: number): NoticeTime {
    return NoticeClock.#with(time, NoticeClock.left(time, now), true, now);
  }

  static release(time: NoticeTime, now: number): NoticeTime {
    return NoticeClock.#with(time, Math.max(time.left, Math.min(NoticeClock.GRACE, time.total)), false, now);
  }

  /** What is left now */
  static left({ left, endsAt }: NoticeTime, now: number): number {
    return endsAt === null ? left : Math.max(endsAt - now, 0);
  }

  static #with({ total, round }: Pick<NoticeTime, 'total' | 'round'>, left: number, held: boolean, now: number): NoticeTime {
    return { total, left, endsAt: held || left === Infinity ? null : now + left, round };
  }
}
