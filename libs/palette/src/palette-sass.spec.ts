import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { compile } from 'sass';

import { PaletteSass } from './palette-sass';

describe('PaletteSass', () => {
  const dir = mkdtempSync(join(tmpdir(), 'palette-sass-'));
  /** `index` is this package's Sass module, as `pkg:@telperion/palette/palette` would load it */
  const options = { loadPaths: [__dirname] };
  const file = (name: string, source: string): string => {
    const path = join(dir, name);
    writeFileSync(path, source);

    return path;
  };
  const theme = file(
    'theme.scss',
    `@use 'index' as palette;

// The theme's own colours
$colors: (primary: #1f5aa6, danger: red, 'brand': rgb(10 20 30));
$black: #111;
$white: #ffffff;
$schemes: (text: (black, neutral-40), accent: (red, primary-300));
$radius: 4px;

:root {
  @include palette.palette($colors, $black, $white, $step: 100);
  @include palette.schemes($schemes);
}
`,
  );

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('reads the config of a theme that includes the mixins, colours as #rrggbb', () => {
    expect(PaletteSass.config(theme, options)).toEqual({
      colors: { primary: '#1f5aa6', danger: '#ff0000', brand: '#0a141e' },
      black: '#111111',
      white: '#ffffff',
      schemes: { text: ['black', 'neutral-40'], accent: ['red', 'primary-300'] },
    });
  });

  it('gives the same colours as the stylesheet compiles to', () => {
    const palette = PaletteSass.palette(theme, options);
    const { css } = compile(theme, options);
    // The mixed shades; a 500 is the colour as written (`red`)
    const shades = [...css.matchAll(/--tp-color-((?:primary|danger|brand|neutral)-(?!500:)\d+):\s*([^;]+);/g)];
    /** A colour Sass wrote (`rgb(r, g, b)` or `#rrggbb`) as `#rrggbb` */
    const hex = (value: string): string => {
      const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(value.trim());

      return rgb ? `#${rgb.slice(1).map(channel => Number(channel).toString(16).padStart(2, '0')).join('')}` : value.trim().toLowerCase();
    };

    expect(shades.length).toBeGreaterThan(30);
    expect(shades.filter(([, token = '', value = '']) => hex(value) !== palette.color(token))).toEqual([]);
  });

  it('takes a file URL', () => {
    expect(PaletteSass.config(pathToFileURL(theme), options).colors['primary']).toBe('#1f5aa6');
  });

  it('leaves the ends and the schemes to the defaults when the stylesheet has none', () => {
    const config = PaletteSass.config(file('plain.scss', '$colors: (primary: #1f5aa6);'), options);

    expect(config).toEqual({ colors: { primary: '#1f5aa6' }, black: undefined, white: undefined, schemes: {} });
    expect(PaletteSass.palette(file('plain-palette.scss', '$colors: (primary: #1f5aa6);')).black).toBe('#000000');
  });

  it('reads $dark: swap-ends, so the palette checks the dark scheme\'s shades', () => {
    const swapped = file('swapped.scss', `$colors: (primary: #1f5aa6);\n$black: #1a1a1a;\n$dark: swap-ends;`);

    expect(PaletteSass.config(swapped, options).dark).toBe('swap-ends');
    expect(PaletteSass.palette(swapped, options).color('white', 'dark')).toBe('#1a1a1a');
    expect(PaletteSass.config(file('unswapped.scss', '$colors: (primary: #1f5aa6);\n$dark: null;'), options).dark).toBeUndefined();
  });

  it('refuses a stylesheet without a $colors map', () => {
    expect(() => PaletteSass.config(file('empty.scss', '$black: #000;'), options)).toThrow(/has no \$colors map/);
  });
});
