/** A run of letters and digits as people write them in file names: `normal`, `DarkMode`, `CJK`, `v2` */
const WORD = String.raw`(?:[A-Z]+|[A-Z]?[a-z]+(?:[A-Z][a-z]+)*)?\d*`;
/** What follows the hash: `.js`, `.js.map`, `.chunk.css.map` */
const EXTENSIONS = String.raw`(?:\.\w+){1,3}$`;

/**
 * The names builders give to content-hashed files:
 *
 * - `-` and 8 characters with a capital letter: Angular and esbuild (`chunk-GST6CRB7.js`), Vite and Rollup
 *   (`index-BkX3_a9Z.js`). Mixed-case ones that read as words (`logo-DarkMode.svg`, `noto-CJK-Bold.ttf`) don't count.
 * - 8 or more hex digits, with a letter and a digit among them, as a part of the name or all of it: webpack
 *   (`main.8d3f1a2b.js`, `6ce24c58023cc2f8fd88.svg`)
 *
 * In doubt a name is not hashed: revalidating a hashed file costs a request, while keeping another file for a year
 * shows an old one.
 *
 * Internal to this package: not exported.
 */
export const HASHED_FILE_NAMES: readonly RegExp[] = [
  new RegExp(String.raw`-(?=[\w-]*[A-Z])(?:[A-Z\d]{8}|(?!${WORD}(?:[-_]${WORD})*\.)[\w-]{8})${EXTENSIONS}`),
  new RegExp(String.raw`(?:^|[/.-])(?=\d*[a-f])(?=[a-f]*\d)[\da-f]{8,}${EXTENSIONS}`),
];
