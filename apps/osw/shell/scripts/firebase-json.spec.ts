import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SCRIPT = join(__dirname, '../../kit/build/scripts/firebase-json.mjs');
const publicDir = mkdtempSync(join(tmpdir(), 'firebase-json-'));
const hosting = (env: Record<string, string>) =>
	JSON.parse(execFileSync(process.execPath, [SCRIPT], { env: { ...process.env, SITE: 'site', PUBLIC_DIR: publicDir, ...env }, encoding: 'utf8' })).hosting;

beforeAll(() => {
	['elements', 'assets'].forEach((folder) => mkdirSync(join(publicDir, folder)));
	writeFileSync(join(publicDir, 'elements/index.html'), '');
});

afterAll(() => rmSync(publicDir, { recursive: true }));

describe('firebase-json.mjs', () => {
	it("serves a library's HTML for its paths without a file, and the site's for the rest", () => {
		expect(hosting({ PAGES: 'true' })).toMatchObject({
			trailingSlash: false,
			rewrites: [
				{ source: '/elements/**', destination: '/elements/index.html' },
				{ source: '**', destination: '/index.html' },
			],
		});
	});

	it('leaves a remote as it was: one rewrite and no trailing slash rule', () => {
		const config = hosting({ PAGES: 'false' });

		expect(config.rewrites).toEqual([{ source: '**', destination: '/index.html' }]);
		expect(config).not.toHaveProperty('trailingSlash');
	});
});
