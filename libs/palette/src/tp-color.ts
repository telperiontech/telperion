/**
 * The names of the palette colours `@telperion/elements` reads, as `--tp-color-<name>`. The elements compute the
 * text colour on each themselves. The Sass `palette()` mixin with its default prefix writes all of them when its
 * colours have these names; `neutral` and `contrast` it writes on its own.
 */
export const TP_COLOR_NAMES = Object.freeze([
  'primary',
  'secondary',
  'tertiary',
  'quaternary',
  'success',
  'warning',
  'danger',
] as const);

/** A colour name of the `--tp-color-*` contract: one of {@link TP_COLOR_NAMES} */
export type TpColorName = (typeof TP_COLOR_NAMES)[number];

/** The custom property prefix `@telperion/elements` reads, and the Sass mixin's default */
export const TP_COLOR_PREFIX = 'tp-color';
