import { compileString } from 'sass';

import { ThemePalette } from './theme-palette';

interface TailwindOptions {
  loadModule(id: string, base: string): Promise<{ path: string; base: string; module: unknown }>;
}

// Not an import: Tailwind's types are only in its `exports` map, which this project's module resolution does not read
const { compile } = jest.requireActual<{ compile(css: string, options: TailwindOptions): Promise<{ build(classes: string[]): string }> }>('tailwindcss');
const loadModule: TailwindOptions['loadModule'] = async (id, base) => ({ path: id, base, module: jest.requireActual(id) });

/** The CSS Tailwind writes for `classes`, with the typography plugin and `include` */
async function tailwind(classes: readonly string[], include: string): Promise<string> {
  const { css } = compileString(`
    @use 'index' as palette;

    @plugin '@tailwindcss/typography';
    @theme { @include palette.palette((primary: #1f5aa6, danger: #da1e28), #1a1a1a, #ffffff, $prefix: 'color', $mode: runtime, $dark: swap-ends); }
    ${include}
    @tailwind utilities;
  `, { loadPaths: [__dirname] });

  return (await compile(css, { loadModule })).build([...classes]);
}

/** The value each `--tw-prose-*` colour ends up with: the last one written for the class */
function proseColors(css: string): Map<string, string> {
  return new Map(Array.from(css.matchAll(/--tw-prose-([a-z-]+): ([^;]+);/g), ([, name, value]) => [name, value]));
}

describe('the tailwind-prose() mixin', () => {
  it('gives every colour of the prose class a shade of the palette', async () => {
    const colors = proseColors(await tailwind(['prose'], '@include palette.tailwind-prose();'));
    const own = [...colors].filter(([name]) => !name.startsWith('invert-'));

    expect(own.length).toBeGreaterThan(15);
    expect(own.filter(([, value]) => !value.startsWith('var(--color-'))).toEqual([]);
  });

  it('keeps its colours next to a size of the plugin', async () => {
    const colors = proseColors(await tailwind(['prose', 'prose-lg'], '@include palette.tailwind-prose();'));

    expect(colors.get('body')).toBe('var(--color-neutral-900)');
  });

  it('leaves the plugin\'s backticks out of inline code', async () => {
    const css = await tailwind(['prose'], '@include palette.tailwind-prose();');

    expect(css.lastIndexOf('content: none')).toBeGreaterThan(css.lastIndexOf('content: "`"'));
  });

  it('writes the shades it reads to the theme', async () => {
    expect(await tailwind(['prose'], '@include palette.tailwind-prose();')).toMatch(/--color-neutral-900: color-mix/);
  });

  it('takes the colour of links and the prefix', async () => {
    const colors = proseColors(await tailwind(['prose'], `@include palette.tailwind-prose($links: danger-600, $prefix: 'brand');`));

    expect(colors.get('links')).toBe('var(--brand-danger-600)');
    expect(colors.get('headings')).toBe('var(--brand-black)');
  });

  it('writes nothing for a page without prose', async () => {
    expect(await tailwind(['block'], '@include palette.tailwind-prose();')).not.toContain('--tw-prose');
  });

  it('keeps text readable in light and in dark', () => {
    const palette = new ThemePalette({ colors: { primary: '#1f5aa6' }, black: '#1a1a1a', white: '#ffffff', dark: 'swap-ends' });

    expect(palette.problems([
      ...['black', 'neutral-900', 'neutral-800', 'neutral-700', 'primary-700'].map(text => ({ text, background: 'white' })),
      { text: 'black', background: 'neutral-50' },
    ])).toEqual([]);
  });
});
