import type { LanguageRegistration } from "shiki/core";

import type { LanguageLoader } from "./language-loader";

/** A lazily imported grammar module, as `@shikijs/langs/<id>` (or `shiki/langs/<id>.mjs`) exports it. */
export type LanguageImport = () => Promise<{ default: readonly LanguageRegistration[] }>;

/**
 * Builds a {@link LanguageLoader} from a map of language names to grammar
 * imports. Only the listed languages load (each through its own `import()`,
 * so bundlers split it into a lazy chunk); any other name renders as plain
 * text. List each alias the pages use as its own key.
 *
 * ```ts
 * import { languageLoaderFrom, setLanguageLoader } from "@telperion/elements/code/core";
 *
 * const yaml = () => import("shiki/langs/yaml.mjs");
 * setLanguageLoader(languageLoaderFrom({ yaml, yml: yaml }));
 * ```
 */
export function languageLoaderFrom(imports: Readonly<Record<string, LanguageImport>>): LanguageLoader {
  const byName = new Map(Object.entries(imports));

  return async name => (await byName.get(name)?.())?.default;
}
