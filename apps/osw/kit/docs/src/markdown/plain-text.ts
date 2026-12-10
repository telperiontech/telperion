import { INLINE_TOKEN, LINK_TOKEN } from './inline-tokens';

/** The text a token shows: a link's label (inline markdown itself, ``[`name`](url)``), the content of code and bold */
const tokenText = (token: string) => {
	const [, label] = token.match(LINK_TOKEN) ?? [];

	return label === undefined ? token.replace(/^(`|\*\*|__)|(`|\*\*|__)$/g, '') : plainText(label);
};

/** Inline markdown as the plain text it shows, for places that cannot hold markup: links in a link, meta descriptions, search */
export const plainText = (markdown: string): string =>
	markdown
		.split(INLINE_TOKEN)
		.map((part, index) => (index % 2 ? tokenText(part) : part))
		.join('');
