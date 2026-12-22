import '@angular/compiler';
import { describe, expect, it } from 'vitest';

import { DurationPipe } from './duration.pipe';

describe('DurationPipe', () => {
  const start = '2026-01-02T03:04:05Z';
  const after = (seconds: number) => new DurationPipe().transform(start, new Date(Date.parse(start) + seconds * 1000).toISOString());

  it('says the two largest units', () => {
    expect([0, 45, 60, 200, 3600, 3840, 3601, 97_200].map(after)).toEqual(['0s', '45s', '1m', '3m 20s', '1h', '1h 4m', '1h', '1d 3h']);
  });

  it('takes a time that runs backwards as none', () => {
    expect(after(-5)).toBe('0s');
  });
});
