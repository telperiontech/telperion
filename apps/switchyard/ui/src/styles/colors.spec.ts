import { WCAG_CONTRAST } from '@telperion/palette';
import { PaletteSass } from '@telperion/palette/palette-sass';
import { describe, expect, it } from 'vitest';

const palette = PaletteSass.palette(new URL('./colors.scss', import.meta.url));
/** Cards are white, the page neutral-30. */
const surfaces = ['white', 'neutral-30'];

describe('the theme', () => {
  it('keeps every text colour readable in light and dark', () => {
    const texts = ['black', 'neutral-600', 'success-700', 'warning-700', 'danger-700', 'danger-600', 'secondary-700'];

    expect(palette.problems(surfaces.flatMap(background => texts.map(text => ({ text, background }))))).toEqual([]);
  });

  it('keeps the slot bar visible on a card and on its track', () => {
    expect(
      palette.problems([
        { text: 'primary', background: 'white', minimum: WCAG_CONTRAST.NonText },
        { text: 'primary', background: 'neutral-120', minimum: WCAG_CONTRAST.NonText },
      ]),
    ).toEqual([]);
  });
});
