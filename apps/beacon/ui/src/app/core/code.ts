import { languageLoaderFrom, setLanguageLoader } from '@telperion/elements/code/core';

/**
 * `<tp-code>` with only the grammars Beacon shows: the binary embeds the UI build, so the default entry's
 * hundreds of grammar chunks would ship in it. Pages import this module for its side effect.
 */
const yaml = () => import('shiki/langs/yaml.mjs');
setLanguageLoader(languageLoaderFrom({ yaml }));
