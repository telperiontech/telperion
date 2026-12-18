/**
 * Variables {@link substituteEnvReferences} reads, e.g. `process.env` merged with `.env` files
 */
export type ReferenceEnv = Readonly<Record<string, string | undefined>>;

/**
 * `#{NAME}` references of the copy executor's `replace` values
 */
const REFERENCE = /#\{(\w+)\}/g;

/**
 * Replaces every `#{NAME}` in `text` with the environment variable `NAME`
 *
 * @throws Error naming every referenced variable that is not set, so a copy never writes `undefined`
 */
export function substituteEnvReferences(text: string, env: ReferenceEnv): string {
  const missing = [...new Set([...text.matchAll(REFERENCE)].map(([, name]) => name))].filter(name => env[name] === undefined);

  if (missing.length) {
    throw new Error(`Environment variables referenced in "${text}" are not set: ${missing.join(', ')}`);
  }

  return text.replace(REFERENCE, (_reference, name: string) => env[name]!);
}
