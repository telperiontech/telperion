import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { parseEnv } from 'node:util';

import { parseTemplate, renderEnv, sharedSecrets, writeEnvFiles } from '../../cli/env-files.mjs';
import { folder, write } from './checkout-fixture.mjs';

const placeholders = new Map([['DEV_WEB_URL', 'http://localhost:4000'], ['DEV_WEB_HOST', 'localhost:4000']]);
const render = (template, current = {}) => {
	const file = { lines: parseTemplate(template), current };
	return renderEnv(file, { shared: sharedSecrets([file]), placeholders });
};
const values = (template, current) => parseEnv(render(template, current).text);
const SECRET = 'x'.repeat(32);

describe('.env from a template', () => {
	test('comments, order and plain values stay; addresses are filled in', () => assert.equal(
		render('# About\nA=1 # one\n\nB="${DEV_WEB_URL}/x" # two\nC=${DEV_WEB_HOST}\n# D=${DEV_NOPE_URL}\nE=${OTHER}\n').text,
		'# About\nA=1 # one\n\nB="http://localhost:4000/x" # two\nC=localhost:4000\n# D=${DEV_NOPE_URL}\nE=${OTHER}\n'));
	test('an address that does not exist is named, with those that do', () => assert.throws(() => render('A=${DEV_NOPE_URL}\n'), /DEV_NOPE_URL.*DEV_WEB_URL, DEV_WEB_HOST/));
	test('a generated value is made once', () => {
		assert.match(values('A=<generated>\n').A, /^[\w-]{43}$/);
		assert.equal(values('A=<generated: signs cookies> # c\n', { A: SECRET }).A, SECRET);
		assert.notEqual(values('A=<generated>\n', { A: 'short' }).A, 'short');
	});
	test('what a person fills in is kept; only a missing required value is reported', () => {
		assert.deepEqual({ ...values('A=<optional: x>\nB=<your key>\n', { A: 'a', B: 'b' }) }, { A: 'a', B: 'b' });
		const { text, unset } = render('A=<optional: like https://<user>.example.com>\nB=<your key>\nC=<your id>\n', { C: '<your id>' });
		assert.deepEqual([text, unset], ['A=\nB=\nC=\n', ['B', 'C']]);
	});
	test('a plain value of the template wins over the current one', () => assert.equal(values('A=new\n', { A: 'old' }).A, 'new'));
	test('keys the template does not have are kept, whatever is in them', () => {
		const current = { LINES: 'a\nb', MINE: 'a b # c', QUOTES: `it's "it"` };
		const { text, kept } = render('A=1\n', current);
		assert.deepEqual(kept, Object.keys(current));
		assert.deepEqual({ ...parseEnv(text) }, { A: '1', ...current });
		assert.equal(render('A=1\n', parseEnv(text)).text, text);
	});
	test('a template with CRLF', () => assert.equal(render('A=<optional>\r\nB=2\r\n').text, 'A=\nB=2\n'));
	test('a shared value without a name is refused', () => assert.throws(() => render('A=<shared>\n'), /A: <shared \.\.\.> needs a name/));
});

describe('the files of a checkout', () => {
	const read = (root, path) => ({ ...parseEnv(readFileSync(join(root, path), 'utf8')) });
	const templates = ['api/.env.example', 'idp/.env.template'];
	const files = { 'api/.env.example': 'SECRET=<shared client>\nKEY=<generated>\n', 'idp/.env.template': 'CLIENT_SECRET=<shared client>\nKEY=<generated>\n' };

	test('a shared value is one in all files, under any key, and an existing one wins', () => {
		const root = folder({ ...files, 'idp/.env': `CLIENT_SECRET=${SECRET}\n` });
		writeEnvFiles(root, templates, placeholders);
		const [api, idp] = [read(root, 'api/.env'), read(root, 'idp/.env')];
		assert.deepEqual([api.SECRET, idp.CLIENT_SECRET], [SECRET, SECRET]);
		assert.notEqual(api.KEY, idp.KEY);
	});
	test('an error names the template and leaves every file as it was', () => {
		const root = folder({ ...files, 'api/.env': 'KEY=mine\n', 'idp/.env.template': 'A=<shared>\n' });
		assert.throws(() => writeEnvFiles(root, templates, placeholders), /^Error: idp\/\.env\.template: A: /);
		assert.equal(readFileSync(join(root, 'api/.env'), 'utf8'), 'KEY=mine\n');
	});
	test("a worktree starts with the main checkout's values, and then has its own", () => {
		const main = folder({ ...files, '.gitignore': '.env\nworktree\n' });
		const git = (...args) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.com', ...args], { cwd: main, stdio: 'ignore' });
		git('init');
		git('add', '.');
		git('commit', '-m', 'x');
		git('worktree', 'add', 'worktree');
		writeEnvFiles(main, templates, placeholders);
		const worktree = join(main, 'worktree');
		writeEnvFiles(worktree, templates, placeholders);
		assert.deepEqual(read(worktree, 'api/.env'), read(main, 'api/.env'));
		write(worktree, { 'api/.env': `KEY=${SECRET}\n` });
		writeEnvFiles(worktree, templates, placeholders);
		assert.equal(read(worktree, 'api/.env').KEY, SECRET);
	});
});
