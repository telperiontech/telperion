import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderHead } from './render-head';

const template = readFileSync(join(__dirname, '../../src/index.html'), 'utf8');
const head = { title: 'Fetching · ng-pack', description: 'A request as a signal' };

describe('renderHead', () => {
	it("puts the page's title, description and link preview tags into the shell's index.html", () => {
		const html = renderHead(template, head);

		expect(html.match(/<title>.*<\/title>/g)).toEqual(['<title>Fetching · ng-pack</title>']);
		expect(html.match(/<meta name="description".*/g)).toEqual(['<meta name="description" content="A request as a signal" />']);
		expect(html).toContain('<meta property="og:title" content="Fetching · ng-pack" />');
		expect(html).toContain('<meta property="og:description" content="A request as a signal" />');
		expect(html).toContain('<meta property="og:site_name" content="Telperion Open Source" />');
		expect(html).toContain('<meta name="twitter:card" content="summary" />');
	});

	it('keeps the rest of the document', () => {
		const rest = (html: string) => html.slice(html.indexOf('<base'));

		expect(rest(renderHead(template, head))).toBe(rest(template));
	});

	it('escapes markup and takes `$` literally', () => {
		const html = renderHead(template, { title: 'Drag & Drop', description: 'A "<dialog>" for $& and $1' });

		expect(html).toContain('<title>Drag &amp; Drop</title>');
		expect(html).toContain('<meta name="description" content="A &quot;&lt;dialog&gt;&quot; for $&amp; and $1" />');
	});

	it('fails when the template has no title to replace', () => {
		expect(() => renderHead('<head></head>', head)).toThrow('index.html has no <title>');
	});
});
