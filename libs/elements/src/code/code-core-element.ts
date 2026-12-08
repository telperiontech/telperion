import { CodeElement } from "./code-element-base";

/**
 * Core entry for `<tp-code>`: the element without a grammar loader, so a
 * bundle holds only the languages the app registers with
 * `setLanguageLoader()` (e.g. `languageLoaderFrom({ yaml })`). Until then,
 * and for any other language, code renders as plain text. The default entry
 * (`@telperion/elements/code`) instead makes every Shiki language a lazy
 * chunk of the build.
 */
if (!customElements.get("tp-code")) customElements.define("tp-code", CodeElement);

export { CodeElement };
export { setLanguageLoader, getLanguageLoader, type LanguageLoader } from "./language-loader";
export { languageLoaderFrom, type LanguageImport } from "./language-loader-from";
export type { CodeVariant, CodeCopyEventDetail, CodeHighlightEventDetail } from "./types";
