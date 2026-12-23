// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { navigate } from '@osw/core';
import { trackPageHead } from './page-head';

const description = () => document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content;
const canonical = () => document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
let stop: () => void;

beforeEach(() => {
	window.history.replaceState(null, '', '/elements');
	document.head.innerHTML = '<title>elements · Telperion Open Source</title><meta name="description" content="Web components" />';
	stop = trackPageHead();
});

afterEach(() => stop());

describe('trackPageHead', () => {
	it("keeps the served page's title and description", () => {
		expect(document.title).toBe('elements · Telperion Open Source');
		expect(description()).toBe('Web components');
		expect(canonical()).toBe(`${window.location.origin}/elements`);
	});

	it("resets them to the site's on another page, for its remote to override", () => {
		navigate('/nowhere');

		expect(document.title).toBe('Telperion Open Source');
		expect(description()).toContain('Open-source TypeScript utilities');
		expect(canonical()).toBe(`${window.location.origin}/nowhere`);
	});

	it('leaves them alone when only the hash or query changes', () => {
		navigate('/elements?story=1#api');

		expect(document.title).toBe('elements · Telperion Open Source');
		expect(description()).toBe('Web components');
	});
});
