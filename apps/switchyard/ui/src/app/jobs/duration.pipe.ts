import { Pipe, PipeTransform } from '@angular/core';

/** The time between two dates, in its two largest units: `45s`, `3m 20s`, `1h 4m`, `2d 3h`. */
@Pipe({ name: 'duration' })
export class DurationPipe implements PipeTransform {
  private static readonly UNITS = [
    { suffix: 'd', seconds: 86_400, of: Infinity },
    { suffix: 'h', seconds: 3_600, of: 24 },
    { suffix: 'm', seconds: 60, of: 60 },
    { suffix: 's', seconds: 1, of: 60 },
  ];

  transform(from: string, to: string): string {
    return DurationPipe.words(Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000)));
  }

  /** Whole seconds in their two largest units. */
  static words(seconds: number): string {
    const parts = DurationPipe.UNITS.map(unit => ({ ...unit, amount: Math.floor(seconds / unit.seconds) % unit.of }));
    const largest = parts.findIndex(part => part.amount > 0);

    return (
      parts
        .slice(largest, largest + 2)
        .filter(part => part.amount > 0)
        .map(part => part.amount + part.suffix)
        .join(' ') || '0s'
    );
  }
}
