import { compileString } from 'sass';

import { ThemePalette } from './theme-palette';
import { TP_COLOR_NAMES } from './tp-color';

/** The custom properties a stylesheet using the mixins writes, by name */
function compile(body: string): ReadonlyMap<string, string> {
  const { css } = compileString(`@use 'index' as palette;\n${body}`, { loadPaths: [__dirname] });

  return new Map([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name = '', value = '']) => [name, value.trim()]));
}

/** A colour Sass wrote (`rgb(r, g, b)` or `#rrggbb`) as `#rrggbb` */
function hex(value: string): string {
  const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(value);

  return rgb ? `#${rgb.slice(1).map(channel => Number(channel).toString(16).padStart(2, '0')).join('')}` : value.toLowerCase();
}

describe('the palette() mixin', () => {
  const colors = { primary: '#1f5aa6', warning: '#f1c21b' };
  const props = compile(`:root { @include palette.palette((primary: #1f5aa6, warning: #f1c21b), $black: #111111, $white: #ffffff); }`);

  it('writes the same colours as ThemePalette, shade by shade', () => {
    const palette = new ThemePalette({ colors, black: '#111111', white: '#ffffff' });
    const tokens = [...props.keys()].filter(name => name.startsWith('--tp-color-')).map(name => name.replace('--tp-color-', '')).filter(token => token !== 'contrast');

    expect(tokens.length).toBeGreaterThan(290);
    expect(tokens.filter(token => hex(props.get(`--tp-color-${token}`) ?? '') !== palette.color(token))).toEqual([]);
  });

  it('writes shades 10 to 990 by default, the 500 as the colour itself', () => {
    expect(props.has('--tp-color-primary-10')).toBe(true);
    expect(props.has('--tp-color-primary-990')).toBe(true);
    expect(props.has('--tp-color-primary-1000')).toBe(false);
    expect(props.get('--tp-color-primary-500')).toBe('#1f5aa6');
  });

  it('names no text colours: they are computed from the colour behind the text', () => {
    expect([...props.keys()].filter(name => name.includes('-on-'))).toEqual([]);
  });

  it('writes every --tp-color-* name @telperion/elements reads', () => {
    const contract = compile(`:root { @include palette.palette((${TP_COLOR_NAMES.map(name => `${name}: #808080`).join(', ')})); }`);
    const names = ['black', 'white', 'contrast', 'neutral', ...TP_COLOR_NAMES];

    expect(names.filter(name => !contract.has(`--tp-color-${name}`))).toEqual([]);
  });

  it('takes a prefix and a step', () => {
    const custom = compile(`:root { @include palette.palette((brand: #336699), $prefix: 'ys', $step: 250); }`);

    expect([...custom.keys()].filter(name => name.startsWith('--ys-brand'))).toEqual(['--ys-brand', '--ys-brand-250', '--ys-brand-500', '--ys-brand-750']);
  });

  it('mixes the custom properties at runtime in runtime mode', () => {
    const runtime = compile(`:root { @include palette.palette((primary: #1f5aa6), $mode: runtime, $step: 250); }`);

    expect(runtime.get('--tp-color-primary-250')).toBe('color-mix(in oklab, var(--tp-color-primary) 50%, var(--tp-color-white))');
    expect(runtime.get('--tp-color-primary-500')).toBe('var(--tp-color-primary)');
    expect(runtime.get('--tp-color-primary-750')).toBe('color-mix(in oklab, var(--tp-color-primary) 50%, var(--tp-color-black))');
    expect(runtime.get('--tp-color-neutral-250')).toBe('color-mix(in oklab, var(--tp-color-black) 25%, var(--tp-color-white))');
  });

  it('writes the ends for @telperion/elements with the default prefix only', () => {
    expect(Number(props.get('--tp-contrast-white-y'))).toBeCloseTo(1, 5);
    expect(compile(`:root { @include palette.palette((brand: #336699), $prefix: 'color'); }`).has('--tp-contrast-threshold')).toBe(false);
  });

  it('writes pure ends by default: the threshold where black and white contrast equally', () => {
    expect(Number(compile(`:root { @include palette.contrast-ends; }`).get('--tp-contrast-threshold'))).toBeCloseTo(0.17913, 5);
  });

  describe('with $dark: swap-ends', () => {
    const swapped = compile(`:root { @include palette.palette((primary: #1f5aa6), $black: #1a1a1a, $mode: runtime, $step: 250, $dark: swap-ends); }`);

    it('writes the ends as light-dark() pairs that trade places in the dark scheme', () => {
      expect(swapped.get('--tp-color-black')).toBe('light-dark(#1a1a1a, #ffffff)');
      expect(swapped.get('--tp-color-white')).toBe('light-dark(#ffffff, #1a1a1a)');
    });

    it('mixes every shade from the ends, so each follows them', () => {
      expect(swapped.get('--tp-color-primary-250')).toBe('color-mix(in oklab, var(--tp-color-primary) 50%, var(--tp-color-white))');
      expect(swapped.get('--tp-color-neutral-250')).toBe('color-mix(in oklab, var(--tp-color-black) 25%, var(--tp-color-white))');
      expect(swapped.get('--tp-color-contrast')).toBe('var(--tp-color-black)');
    });

    it('keeps the base colours', () => {
      expect(swapped.get('--tp-color-primary')).toBe('#1f5aa6');
    });

    it('flips to the colours ThemePalette computes for the dark scheme: those of the swapped ends', () => {
      const palette = new ThemePalette({ colors: { primary: '#1f5aa6' }, black: '#1a1a1a', dark: 'swap-ends' });
      const dark = compile(`:root { @include palette.palette((primary: #1f5aa6), $black: #ffffff, $white: #1a1a1a); }`);
      const tokens = [...dark.keys()].map(name => name.replace('--tp-color-', '')).filter(token => /-\d+$/.test(token));

      expect(tokens.length).toBeGreaterThan(190);
      expect(tokens.filter(token => hex(dark.get(`--tp-color-${token}`) ?? '') !== palette.color(token, 'dark'))).toEqual([]);
    });

    it('takes the value quoted as well', () => {
      const quoted = compile(`:root { @include palette.palette((a: #808080), $mode: runtime, $step: 500, $dark: 'swap-ends'); }`);

      expect(quoted.get('--tp-color-white')).toBe('light-dark(#ffffff, #000000)');
    });

    it('needs runtime mode, where the shades are mixed from the ends', () => {
      expect(() => compile(`:root { @include palette.palette((a: #000), $dark: swap-ends); }`)).toThrow(/needs \$mode: runtime/);
    });

    it('refuses a value it does not know', () => {
      expect(() => compile(`:root { @include palette.palette((a: #000), $mode: runtime, $dark: invert); }`)).toThrow(/null or swap-ends/);
    });
  });

  it('writes plain ends without $dark', () => {
    expect(props.get('--tp-color-black')).toBe('#111111');
    expect(props.get('--tp-color-white')).toBe('#ffffff');
  });

  it('refuses a mode it does not know', () => {
    expect(() => compile(`:root { @include palette.palette((a: #000), $mode: live); }`)).toThrow(/static or runtime/);
  });
});

describe('the schemes() mixin', () => {
  it('writes light-dark() pairs of palette tokens', () => {
    const props = compile(`:root { @include palette.schemes((text: (black, neutral-40), accent: (primary-500, primary-300))); }`);

    expect(props.get('--tp-color-text')).toBe('light-dark(var(--tp-color-black), var(--tp-color-neutral-40))');
    expect(props.get('--tp-color-accent')).toBe('light-dark(var(--tp-color-primary-500), var(--tp-color-primary-300))');
  });
});

describe('the mix-oklab() function', () => {
  it('mixes as the browser does', () => {
    const props = compile(`:root { --mixed: #{palette.mix-oklab(#1f5aa6, #ffffff, 60%)}; }`);

    expect(hex(props.get('--mixed') ?? '')).toBe('#789bcc');
  });
});
