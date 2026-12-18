/**
 * Values that may stand for an alias: they are written into the text as strings
 */
export type AliasValues = Readonly<Record<string, string | number | boolean>>;

/**
 * Replaces every `<<name>>` in `text` with the value of the alias `name`
 *
 * Shared by `run-parallel` (`aliases`) and `platform-runner` (platform variables), so both read
 * `<<name>>` the same way: every occurrence is replaced, names are matched literally (no regular
 * expression), and names without a value are left as they are.
 */
export function replaceAliases(text: string, aliases: AliasValues): string {
  return Object.entries(aliases).reduce((result, [name, value]) => result.replaceAll(`<<${name}>>`, String(value)), text);
}
