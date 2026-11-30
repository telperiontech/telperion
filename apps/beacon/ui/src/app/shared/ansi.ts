/** A run of text in one style. */
export interface AnsiSegment {
  text: string;
  /** Tailwind classes for its colour and weight; "" for the default style. */
  classes: string;
}

/**
 * Splits a line with ANSI escape codes into styled segments: SGR colours (30–37, 90–97) and bold
 * are kept as classes, every other escape sequence is dropped.
 */
export class Ansi {
  private static readonly SEQUENCE = /\x1b\[([0-9;]*)([A-Za-z])/g;

  private static readonly COLOURS: Record<number, string> = {
    31: 'text-danger',
    32: 'text-success',
    33: 'text-warning',
    34: 'text-primary',
    35: 'text-fuchsia-600 dark:text-fuchsia-400',
    36: 'text-cyan-600 dark:text-cyan-400',
    30: 'text-neutral-500',
    37: 'text-neutral-500',
  };

  static segments(line: string): AnsiSegment[] {
    const out: AnsiSegment[] = [];
    let colour = '';
    let bold = false;
    let at = 0;
    const push = (text: string) => {
      if (text) out.push({ text, classes: [colour, bold ? 'font-bold' : ''].filter(Boolean).join(' ') });
    };

    for (const m of line.matchAll(Ansi.SEQUENCE)) {
      push(line.slice(at, m.index));
      at = m.index + m[0].length;

      if (m[2] !== 'm') continue;

      for (const code of (m[1] || '0').split(';').map(Number)) {
        if (code === 0) [colour, bold] = ['', false];
        else if (code === 1) bold = true;
        else if (code === 22) bold = false;
        else if (code === 39) colour = '';
        else if (code >= 90 && code <= 97) colour = Ansi.COLOURS[code - 60] ?? '';
        else if (code >= 30 && code <= 37) colour = Ansi.COLOURS[code] ?? '';
      }
    }

    push(line.slice(at));

    return out;
  }
}
