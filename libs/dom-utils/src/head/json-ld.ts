import type { JsonLdNode } from '@telperion/dom-utils/head/page-head';

/**
 * JSON that is safe as the text of a `<script>`: `<`, `>` and `&` (and the line separators JavaScript once rejected)
 * are written as `\u` escapes, so a value holding `</script>` or `<!--` cannot end the tag
 */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/** Nodes joined into one schema.org graph, as the text of a script; `undefined` without nodes */
export function jsonLdText(jsonLd: JsonLdNode | readonly JsonLdNode[] = []): string | undefined {
  const graph = [jsonLd].flat();

  return graph.length ? scriptJson({ '@context': 'https://schema.org', '@graph': graph }) : undefined;
}
