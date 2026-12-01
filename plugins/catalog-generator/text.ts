/** Collapses whitespace so a doc paragraph fits on one Markdown line */
export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

const HEADING = /^#{1,6}\s+/;
const isTitleOnly = (paragraph: string) => HEADING.test(paragraph) && !paragraph.includes('\n');

/**
 * First paragraph of a doc comment, on one line. A lone Markdown title (`#### Difference`, a style
 * several libraries use) is skipped for the description under it.
 */
export function firstParagraph(text: string): string {
	const paragraphs = text
		.split(/\r?\n\s*\r?\n/)
		.map((paragraph) => paragraph.trim())
		.filter(Boolean);

	return oneLine((paragraphs.find((paragraph) => !isTitleOnly(paragraph)) ?? paragraphs[0] ?? '').replace(HEADING, ''));
}

/** Escapes a value for a Markdown table cell */
export const tableCell = (text: string) => text.replace(/\|/g, '\\|');
