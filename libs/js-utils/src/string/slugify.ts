/** Latin letters that Unicode does not decompose into a plain letter and an accent, lower-cased, and how they are written without */
const LETTERS: Readonly<Record<string, string>> = {
  ı: 'i',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ħ: 'h',
  ŧ: 't',
  ŋ: 'n',
  ə: 'e',
};

/**
 * Options of {@link slugify}
 */
export interface SlugifyOptions {
  /** Most characters of the slug; it never ends in a hyphen, so it may be shorter *(default: no limit)* */
  limit?: number;
}

/**
 * #### Slugify
 *
 * Makes the part of an address that names something, from its name: lower-case letters `a` to `z`, digits, and single
 * hyphens between them.
 *
 * - Accents are dropped (`ç` → `c`), and so are the ones Unicode has no plain form for: `ı` → `i`, `ß` → `ss`,
 *   `ø` → `o`, `æ` → `ae`, `ł` → `l`, …
 * - The result does not depend on the runtime's locale: `I` and `İ` are both `i`.
 * - Everything else, other scripts included, separates words. A name with nothing left gives an empty string, so have a
 *   fallback: `slugify(name) || 'project'`.
 *
 * * * *
 * Example:
 * ```typescript
 * import { slugify } from "@telperion/js-utils/string";
 *
 * slugify('Çınaraltı Kahvesi');                // 'cinaralti-kahvesi'
 * slugify('Çınaraltı Kahvesi', { limit: 10 }); // 'cinaralti'
 * slugify('Straße & Smørrebrød');              // 'strasse-smorrebrod'
 * slugify('東京');                              // ''
 * ```
 * * * *
 * @param text The name to make a slug of
 * @param options The longest slug, see {@link SlugifyOptions}
 * @return The slug; may be empty
 */
export function slugify(text: string, { limit }: SlugifyOptions = {}): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, character => LETTERS[character] ?? '-')
    .replace(/-+/g, '-')
    .replace(/^-/, '')
    .slice(0, limit)
    .replace(/-$/, '');
}
