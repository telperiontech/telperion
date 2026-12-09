import { INLINE_TOKEN, LINK_TOKEN } from './inline-tokens';

/** The text a token shows: a link's label, the content of code and bold */
const tokenText = (token: string) => token.match(LINK_TOKEN)?.[1] ?? token.replace(/^(`|\*\*|__)|(`|\*\*|__)$/g, '');

/** Inline markdown as the plain text it shows, for places that cannot hold markup: links in a link, meta descriptions, search */
export const plainText = (markdown: string) =>
	markdown
		.split(INLINE_TOKEN)
		.map((part, index) => (index % 2 ? tokenText(part) : part))
		.join('');
