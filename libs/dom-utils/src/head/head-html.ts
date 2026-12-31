import type { HeadTag } from '@telperion/dom-utils/head/head-tag';
import { escapeHtml } from '@telperion/js-utils/string/escape-html';

/** The text and the end of each element: `<meta>` and `<link>` have neither, and a script's JSON is safe as it is */
const CONTENTS: Readonly<Record<HeadTag['tag'], (text: string) => string>> = {
  title: text => `${escapeHtml(text)}</title>`,
  meta: () => '',
  link: () => '',
  script: text => `${text}</script>`,
};

/**
 * The tags of {@link headTags} as HTML, one a line, for a page written by a build script or a server
 *
 * ```ts
 * import { headHtml, headTags } from '@telperion/dom-utils/head';
 *
 * const html = template.replace('<!-- head -->', () => headHtml(headTags({ title: 'Pricing', siteName: 'Acme' })));
 * ```
 *
 * @param tags The tags, as `headTags` gives them
 */
export function headHtml(tags: readonly HeadTag[]): string {
  return tags
    .map(({ tag, attrs, text = '' }) => {
      const attributes = Object.entries(attrs).map(([name, value]) => ` ${name}="${escapeHtml(value)}"`);

      return `<${tag}${attributes.join('')}>${CONTENTS[tag](text)}`;
    })
    .join('\n');
}
