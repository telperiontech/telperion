import '@angular/compiler';
import { describe, expect, it } from 'vitest';

import { Figures } from './figures';

const hours = 3600;

describe('Figures', () => {
  it('says a share with a decimal where it matters', () => {
    expect([Figures.share(1, 3), Figures.share(1, 30), Figures.share(0, 5), Figures.share(1, 5000), Figures.share(5, 4), Figures.share(0, 0)]).toEqual([
      '33%',
      '3.3%',
      '0%',
      '<0.1%',
      '125%',
      '–',
    ]);
  });

  it('says the use, and that there was nothing to use', () => {
    const time = { known: 30 * hours, online: 24 * hours, busy: 12 * hours, slots: 192 * hours };

    expect(Figures.use(time)).toEqual({ label: 'Use', value: '6.3%', detail: '12 of 192 slot-hours' });
    expect(Figures.online(time)).toBe('online 1d of 1d 6h');
    expect(Figures.use({ ...time, busy: 0, slots: 0 })).toMatchObject({ value: '–', detail: 'no job slots' });
    expect(Figures.online({ ...time, known: 0, online: 0 })).toBe('nothing recorded');
  });

  it('fills a bar to its end at most, and not at all without slots', () => {
    const filled = (busy: number, slots: number) => Figures.filled({ known: 1, online: 1, busy, slots });

    expect([filled(1, 4), filled(5, 4), filled(0, 0)]).toEqual([0.25, 1, 0]);
  });

  it('says the numbers of jobs, and leaves out what there is none of', () => {
    const jobs = { finished: 1234, seconds: 90_000, wait: { median: 15, slowest: 200 }, duration: { median: 240, slowest: 3600 }, failed: 41, judged: 1100 };

    expect(Figures.jobs(jobs).map(figure => `${figure.value} (${figure.detail})`)).toEqual([
      '1,234 (ran 1d 1h)',
      '15s (slowest 5%: 3m 20s+)',
      '4m (slowest 5%: 1h+)',
      '3.7% (41 of 1,100)',
    ]);
    expect(Figures.jobs({ finished: 0, seconds: 0, failed: 0, judged: 0 }).map(figure => figure.value + figure.detail)).toEqual(['0', '–', '–', '–']);
  });
});
