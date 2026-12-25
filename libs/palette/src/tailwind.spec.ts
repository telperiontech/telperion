import { compileString } from 'sass';

// Not an import: Tailwind's types are only in its `exports` map, which this project's module resolution does not read
const { compile } = jest.requireActual<{ compile(css: string): Promise<{ build(classes: string[]): string }> }>('tailwindcss');

/** The CSS Tailwind writes for `classes`, from a theme of `palette()` and what is added to it */
async function tailwind(classes: readonly string[], { theme = '', rules = '' } = {}): Promise<string> {
  const { css } = compileString(`
    @use 'index' as palette;
    $colors: (primary: #1f5aa6, warning: #f1c21b);

    @theme { @include palette.palette($colors, #1a1a1a, #ffffff, $prefix: 'color', $mode: runtime, $dark: swap-ends); }
    ${theme}
    @include palette.tailwind-auto-text(#1a1a1a, #ffffff);
    @tailwind utilities;
    ${rules}
  `, { loadPaths: [__dirname] });

  return (await compile(css)).build([...classes]);
}

describe('the tailwind-auto-text() mixin', () => {
  it('computes text-auto from the colour behind it, between the ends of the palette', async () => {
    expect(await tailwind(['text-auto'])).toMatch(/\.text-auto \{\s*color: color\(from var\(--tp-surface\) xyz-d65 calc\(0\.0098/);
  });

  it.each(['primary', 'primary-700', 'neutral-40', 'white'])('keeps bg-%s and names its colour', async color => {
    const css = await tailwind([`bg-${color}`]);

    expect(css).toContain(`background-color: var(--color-${color});`);
    expect(css).toContain(`--tp-surface: var(--color-${color});`);
  });

  it('names it in the variants of the class too', async () => {
    expect(await tailwind(['hover:bg-warning'])).toMatch(/:hover \{[^}]*--tp-surface: var\(--color-warning\)/);
  });

  it.each(['bg-primary/20', 'bg-cover', 'bg-center', 'bg-none'])('leaves %s alone: no colour of its own to read on', async name => {
    const css = await tailwind([name]);

    expect(css).toContain('background');
    expect(css).not.toContain('--tp-surface');
  });
});

describe('the inline-shades() mixin', () => {
  const theme = `@theme inline { @include palette.inline-shades($colors, $prefix: 'color'); }`;
  const MIX = 'color-mix(in oklab, var(--color-primary) 60%, var(--color-black))';

  it('mixes a shade where it is used, as the background and as the colour text-auto reads', async () => {
    const css = await tailwind(['bg-primary-700'], { theme });

    expect(css).toContain(`background-color: ${MIX}`);
    expect(css).toContain(`--tp-surface: ${MIX}`);
    expect(css).toMatch(/--color-primary: #1f5aa6/);
    expect(css).toMatch(/--color-black: light-dark/);
  });

  it('takes the 500 from the colour itself, and mixes a neutral from the ends', async () => {
    const css = await tailwind(['bg-primary-500', 'bg-neutral-40'], { theme });

    expect(css).toContain('background-color: var(--color-primary);');
    expect(css).toContain('background-color: color-mix(in oklab, var(--color-black) 4%, var(--color-white))');
  });

  it('still writes the variable of a shade that a rule in the same stylesheet reads', async () => {
    expect(await tailwind([], { theme, rules: '.card { border-color: var(--color-primary-700); }' })).toContain(`--color-primary-700: ${MIX}`);
  });
});
