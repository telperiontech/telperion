import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { compileString, NodePackageImporter, type Options, SassColor, SassMap, sassNull, SassString, type Value } from 'sass';

import type { PaletteConfig, PaletteDark, PaletteSchemes } from './palette-config';
import { ThemePalette } from './theme-palette';

/** How {@link PaletteSass} loads a stylesheet: the `sass` options it passes on */
export type PaletteSassOptions = Pick<Options<'sync'>, 'importers' | 'loadPaths'>;

/**
 * Reads the palette config of a Sass stylesheet in Node, so the stylesheet stays the one place the colours are
 * written and a spec checks the same palette with {@link ThemePalette}. Needs `sass` (1.79+).
 *
 * The stylesheet is loaded as a module and its variables are read as the mixins take them: `$colors` (a map of
 * base colours), `$black`, `$white`, `$schemes` (a map of light and dark token pairs) and `$dark` (`swap-ends`). What else it holds, CSS
 * included, is ignored, so the theme file that includes the mixins can be read as it is:
 *
 * ```scss
 * // theme.scss
 * @use 'pkg:@telperion/palette/palette' as palette;
 *
 * $colors: (primary: #1f5aa6, danger: #da1e28);
 * $black: #111111;
 * $white: #ffffff;
 * $schemes: (text: (black, neutral-40), background: (neutral-40, neutral-910));
 *
 * :root {
 *   @include palette.palette($colors, $black, $white);
 *   @include palette.schemes($schemes);
 * }
 * ```
 *
 * ```ts
 * const palette = PaletteSass.palette('src/theme/theme.scss');
 * ```
 */
export class PaletteSass {
  /**
   * The palette of a stylesheet
   * @param file The stylesheet's path (relative to the working directory) or file URL
   * @param options Where `@use` finds what the stylesheet loads. `pkg:` URLs are resolved as Node does unless
   *   `importers` is given
   */
  static palette(file: string | URL, options?: PaletteSassOptions): ThemePalette {
    return new ThemePalette(PaletteSass.config(file, options));
  }

  /**
   * The palette config of a stylesheet: `$colors`, `$black`, `$white`, `$schemes` and `$dark`, colours as `#rrggbb`
   * @param file The stylesheet's path (relative to the working directory) or file URL
   * @param options Where `@use` finds what the stylesheet loads. `pkg:` URLs are resolved as Node does unless
   *   `importers` is given
   * @throws {TypeError} When the stylesheet has no `$colors` map
   */
  static config(file: string | URL, options?: PaletteSassOptions): PaletteConfig {
    const variables = PaletteSass.#variables(PaletteSass.#url(file), { importers: [new NodePackageImporter()], ...options });
    const value = (name: string): Value | undefined => variables.get(new SassString(name, { quotes: false }));
    const colors = value('colors')?.tryMap();

    if (!colors) throw new TypeError(`${file} has no $colors map`);

    return {
      colors: Object.fromEntries(PaletteSass.#entries(colors).map(([name, color]) => [name, PaletteSass.#hex(color.assertColor(name))])),
      black: PaletteSass.#hex(value('black')?.assertColor('black')),
      white: PaletteSass.#hex(value('white')?.assertColor('white')),
      schemes: Object.fromEntries(
        PaletteSass.#entries(value('schemes')?.tryMap() ?? new SassMap()).map(([name, pair]) => {
          const [light = sassNull, dark = sassNull] = pair.asList;

          return [name, [PaletteSass.#token(light), PaletteSass.#token(dark)]];
        }),
      ) as PaletteSchemes,
      dark: PaletteSass.#dark(value('dark')),
    };
  }

  /** `$dark` as `PaletteConfig.dark`: `swap-ends`, or none for none (and Sass's `null`) */
  static #dark(value: Value | undefined): PaletteDark | undefined {
    const known: Readonly<Record<string, PaletteDark>> = { 'swap-ends': 'swap-ends' };

    return known[value?.realNull ? PaletteSass.#token(value.realNull) : ''];
  }

  /** A path (relative to the working directory) or a file URL, as a file URL */
  static #url(file: string | URL): URL {
    return file instanceof URL ? file : pathToFileURL(resolve(file));
  }

  /** The variables of the module at `url`, by name without the `$` */
  static #variables(url: URL, options: PaletteSassOptions): SassMap {
    const found: SassMap[] = [];

    compileString(`@use 'sass:meta';\n@use '${url.href}' as config;\n$_: palette-sass-read(meta.module-variables(config));`, {
      ...options,
      url: new URL('palette-sass-reader.scss', url),
      functions: {
        'palette-sass-read($variables)': ([variables = sassNull]) => {
          found.push(variables.assertMap('variables'));

          return sassNull;
        },
      },
    });

    return found[0] ?? new SassMap();
  }

  /** A map's entries, keyed by their text */
  static #entries(map: SassMap): [string, Value][] {
    return [...map.contents].map(([key, value]) => [PaletteSass.#token(key), value]);
  }

  /**
   * A token or key as written: `neutral-40`, and `black` or `red`, which Sass reads as colours. A colour's text is
   * its original spelling; a string's text is without its quotes.
   */
  static #token(value: Value): string {
    return value instanceof SassString ? value.text : value.toString();
  }

  /** A colour as `#rrggbb`, its channels in sRGB rounded to 8 bits; none for none (`ThemePalette` has defaults) */
  static #hex<T extends SassColor | undefined>(color: T): T extends SassColor ? string : undefined;
  static #hex(color: SassColor | undefined): string | undefined {
    const rgb = color?.toSpace('rgb').toGamut({ method: 'clip' });

    return rgb && `#${(['red', 'green', 'blue'] as const).map(channel => Math.round(rgb.channel(channel)).toString(16).padStart(2, '0')).join('')}`;
  }
}
