import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { assertExportTarget, checkBuild, pathProblem, writeBuild } from '../../cli/export-files.mjs';
import { readBuilds } from '../../cli/export-stream.mjs';

const file = (path, content = 'x') => ({ path, content: Buffer.from(content) });
const folder = () => mkdtempSync(join(tmpdir(), 'export-'));
const collect = async (chunks, options) => {
	const builds = [];
	for await (const build of readBuilds((async function* () { yield* chunks.map((chunk) => Buffer.from(chunk)); })(), options)) {
		builds.push(build);
	}
	return builds;
};

describe('paths', () => {
	const hostile = [
		'', '/', '/etc/passwd', '//server/share/x', '.', '..', '../x', 'a/../../x', 'a/..', 'a//b', 'a/', './a',
		'..\\x', 'a\\..\\..\\x', '\\\\server\\share\\x', 'C:\\x', 'C:x', 'c:/x', 'a:stream', 'manifest.json::$DATA',
		'NUL', 'nul.txt', 'a/CON', 'com1.js', 'LPT9', 'COM¹', 'aux .txt', 'CONIN$',
		'a.', 'a ', 'a./b', '.. /x', '... ', 'a\0b', 'a\nb', 'a\u001b[2J', 'a?', 'a*', 'a|b', '"a"', '<a>', '\ud800',
		'.git/config', 'a/.git/hooks/post-checkout', '.npmrc', '.env', '.vscode/tasks.json', 'node_modules/x/index.js', 'NODE_MODULES/x', 'git~1/config', 'x'.repeat(1001),
	];
	hostile.forEach((path) => test(`refuses ${JSON.stringify(path.slice(0, 40))}`, () => assert.ok(pathProblem(path))));

	const plain = ['manifest.json', 'new-tab/chunk-A1_b.js.map', 'a b/c (1).png', 'ünïcode/ş.txt', 'icons/16.png', 'console.js', 'a..b'];
	plain.forEach((path) => test(`accepts ${path}`, () => assert.equal(pathProblem(path), undefined)));
});

describe('a build', () => {
	test('is refused for one link', () => assert.throws(() => checkBuild([file('a'), { path: 'b', content: null }]), /not a regular file/));
	test('is refused for names that differ in case', () => assert.throws(() => checkBuild([file('Lib/a'), file('lib/A')]), /ignores case/));
	test('is refused for a name that is a file and a folder', () => assert.throws(() => checkBuild([file('a'), file('A/b')]), /a file and a folder/));

	test('replaces the folder: writes what differs, deletes the rest, touches nothing else', async () => {
		const root = folder();
		mkdirSync(join(root, 'dist/old'), { recursive: true });
		['dist/old/x', 'dist/same', 'outside'].forEach((path) => writeFileSync(join(root, path), 'x'));
		assert.equal(await writeBuild(root, 'dist', [file('same'), file('new/a', 'a'), file('b', 'b')]), 4);
		assert.deepEqual(readdirSync(join(root, 'dist'), { recursive: true }).sort(), ['b', 'new', join('new', 'a'), 'same']);
		assert.equal(readFileSync(join(root, 'outside'), 'utf8'), 'x');
		assert.equal(await writeBuild(root, 'dist', [file('same'), file('new/a', 'a'), file('b', 'b')]), 0);
	});

	test('writes nothing at all when one entry is refused', async () => {
		const root = folder();
		await assert.rejects(writeBuild(root, 'dist', [file('good'), file('../evil')]), /not a relative path/);
		assert.deepEqual(readdirSync(root), []);
	});

	test('does not follow a link on the host, in the folder or on the way to it', async () => {
		const [root, elsewhere] = [folder(), folder()];
		writeFileSync(join(elsewhere, 'keep'), 'x');
		mkdirSync(join(root, 'dist'));
		symlinkSync(elsewhere, join(root, 'dist/linked'), 'junction');
		symlinkSync(elsewhere, join(root, 'out'), 'junction');
		await assert.rejects(writeBuild(root, 'dist', [file('linked/x')]), /is a link/);
		await assert.rejects(writeBuild(root, 'dist', [file('x')]), /is a link/);
		await assert.rejects(writeBuild(root, 'out/deep', [file('x')]), /is a link/);
		assert.deepEqual(readdirSync(elsewhere), ['keep']);
	});

	test('goes only to an ignored folder', () => {
		const root = folder();
		execFileSync('git', ['init', '--quiet', root]);
		writeFileSync(join(root, '.gitignore'), 'dist/\nnode_modules/\n');
		assertExportTarget(root, 'dist/extension');
		assert.throws(() => assertExportTarget(root, 'src'), /not git-ignored/);
		assert.throws(() => assertExportTarget(root, 'node_modules/x'), /node_modules/);
		assert.equal(existsSync(join(root, 'dist')), false);
	});
});

describe('the stream', () => {
	test('gives builds, however it is cut', async () => {
		const text = '{"type":"file","path":"a","size":3}\n1\n2{"type":"other","path":"l"}\n{"type":"end"}\n{"type":"end"}\n';
		for (const chunks of [[text], [...text]]) {
			assert.deepEqual(await collect(chunks), [[file('a', '1\n2'), { path: 'l', content: null }], []]);
		}
	});
	const broken = {
		'no JSON': ['hello\n'], 'null': ['null\n'], 'no path': ['{"type":"file","size":1}\nx'], 'a path that is no string': ['{"type":"file","path":["a"],"size":0}\n'],
		'a negative size': ['{"type":"file","path":"a","size":-1}\n'], 'a size that is no number': ['{"type":"file","path":"a","size":"9"}\n'],
		'a file that ends early': ['{"type":"file","path":"a","size":9}\nabc'], 'a line without end': ['x'.repeat(40_000), 'x'.repeat(40_000)], 'a cut line': ['{"type'],
	};
	Object.entries(broken).forEach(([name, chunks]) => test(`refuses ${name}`, () => assert.rejects(collect(chunks), /stream/)));
	test('refuses too much before it reads it', async () => {
		await assert.rejects(collect(['{"type":"file","path":"a","size":999999999999}\n']), /more than/);
		await assert.rejects(collect(['{"type":"other","path":"a"}\n'.repeat(4)], { maxFiles: 3 }), /more than/);
	});
	test('does not give a build that has no end', async () => assert.deepEqual(await collect(['{"type":"other","path":"a"}\n']), []));
});
