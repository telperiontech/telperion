import { JobNumbers, MachineTime, Spread } from '../core/api';
import { DurationPipe } from '../jobs/duration.pipe';

/** One number in words, and what it is made of. */
export interface Figure {
  label: string;
  value: string;
  detail: string;
}

/** The numbers of a machine, a repo or all of them, in words: the same for the totals and the tables. */
export class Figures {
  private static readonly NONE = '–';

  /** The busy part of the slots, 0 to 1 for a bar; more jobs than slots (a limit lowered while they run) fill it. */
  static filled(time: MachineTime): number {
    return Math.min(1, time.busy / Math.max(1, time.slots));
  }

  static use(time: MachineTime): Figure {
    return {
      label: 'Use',
      value: Figures.share(time.busy, time.slots),
      detail: time.slots ? `${Figures.hours(time.busy)} of ${Figures.hours(time.slots)} slot-hours` : 'no job slots',
    };
  }

  static jobs(jobs: JobNumbers): Figure[] {
    return [
      { label: 'Jobs', value: Figures.count(jobs.finished), detail: jobs.seconds ? `ran ${DurationPipe.words(jobs.seconds)}` : '' },
      { label: 'Wait', ...Figures.spread(jobs.wait) },
      { label: 'Duration', ...Figures.spread(jobs.duration) },
      { label: 'Failed', value: Figures.share(jobs.failed, jobs.judged), detail: jobs.judged ? `${Figures.count(jobs.failed)} of ${Figures.count(jobs.judged)}` : '' },
    ];
  }

  /** How long a machine was there, of the time that is known. */
  static online(time: MachineTime): string {
    return time.known ? `online ${DurationPipe.words(time.online)} of ${DurationPipe.words(time.known)}` : 'nothing recorded';
  }

  /** A part of a whole as a percentage: one decimal where it matters, and never a 0% that hides something. */
  static share(part: number, whole: number): string {
    const percent = (100 * part) / whole;
    const words = percent < 0.1 && part > 0 ? '<0.1%' : `${percent.toLocaleString('en', { maximumFractionDigits: percent < 10 ? 1 : 0 })}%`;

    return whole ? words : Figures.NONE;
  }

  private static spread(times?: Spread): Pick<Figure, 'value' | 'detail'> {
    return times
      ? { value: DurationPipe.words(times.median), detail: `slowest 5%: ${DurationPipe.words(times.slowest)}+` }
      : { value: Figures.NONE, detail: '' };
  }

  private static hours(seconds: number): string {
    return Figures.count(seconds / 3600);
  }

  private static count(n: number): string {
    return n.toLocaleString('en', { maximumFractionDigits: n < 10 ? 1 : 0 });
  }
}
