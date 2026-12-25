// The whole tool against Docker: the bootstrap file, install, mirror, isolation, export, stop and clean-up.
//   DEV_CONTAINERS_IMAGE=<tag> node --test test/integration/containers.test.mjs
// Both linkers run at the same time, as projects of their own. Uses ports 10590-10595 and the public npm registry.

import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import { createFixture } from './fixture.mjs';

const TOKEN = 'fixture-token-that-must-not-leak';
const image = process.env.DEV_CONTAINERS_IMAGE;
assert.ok(image, 'DEV_CONTAINERS_IMAGE must name the image to test');

/** Runs a command to its end: its output, or a rejection */
const exec = (command, args, options) => new Promise((resolve, reject) => {
	execFile(command, args, { timeout: 90_000, ...options }, (error, stdout, stderr) => error ? reject(new Error(`${error.message}\n${stdout}${stderr}`)) : resolve(stdout.trim()));
});
const docker = (...args) => exec('docker', args);

async function until(what, check, seconds = 60) {
	const end = Date.now() + seconds * 1000;
	let last;
	while (Date.now() < end) {
		try {
			if (await check()) {
				return;
			}
		} catch (error) {
			last = error;
		}
		await delay(200);
	}
	throw new Error(`Timed out: ${what}${last ? ` (${last.message})` : ''}`);
}

/** Opens a connection from a container: "open", or why not */
const CONNECT = `const [host, port] = process.argv.slice(1);
const socket = require('net').connect({ host, port, timeout: 3000 });
const end = (text) => { console.log(text); process.exit(); };
socket.on('connect', () => end('open')).on('timeout', () => end('timeout')).on('error', (error) => end(error.code));`;

describe('development containers', { concurrency: true }, () => [{ linker: 'isolated', port: 10590 }, { linker: 'hoisted', port: 10593 }].forEach(({ linker, port }) => describe(`node-linker=${linker}`, { concurrency: false }, () => {
	const name = `dc-fixture-${linker}`;
	const root = createFixture({ name, port, linker });
	const env = { ...process.env, FIXTURE_TOKEN: TOKEN };
	const cli = (...args) => exec(process.execPath, ['dev.mjs', ...args], { cwd: root, env });
	const container = (app, part = 'app') => `${name}-main-${app}-${part}-1`;
	const inside = (app, script) => docker('exec', container(app), 'sh', '-c', script);
	const connect = (app, host, to) => docker('exec', container(app), 'node', '-e', CONNECT, host, String(to));
	const page = async () => (await fetch(`http://127.0.0.1:${port}/`)).text();
	const output = {};
	const start = (app) => {
		output[app] = '';
		const child = spawn(process.execPath, ['dev.mjs', 'run', app], { cwd: root, env });
		[child.stdout, child.stderr].forEach((stream) => stream.on('data', (chunk) => { output[app] += chunk; }));
		return new Promise((resolve) => child.once('exit', resolve));
	};
	const runs = {};

	before(async () => {
		Object.assign(runs, { web: start('web'), builder: start('builder') });
		// Whichever comes first: both run, or one ended
		await Promise.race([Promise.any([runs.web, runs.builder]).then(() => { throw new Error('An app ended'); }), until('both apps run', async () => existsSync(join(root, 'dist/builder/index.html')) && await page() === 'hello', 100)])
			.catch((error) => { throw new Error(`${error.message}\n${output.web}\n${output.builder}`); });
	});
	after(async () => {
		await cli('infra', 'reset').catch(() => {});
		await cli('recreate').catch(() => {});
		const volumes = (await docker('volume', 'ls', '--quiet', '--filter', `name=^${name}-`)).split('\n').filter(Boolean);
		await docker('volume', 'rm', ...volumes);
		await docker('network', 'rm', `${name}-app-web`, `${name}-app-builder`, `${name}-install`);
		rmSync(root, { recursive: true, force: true });
	});

	test('the project gets the pnpm it declares, and only the allowed install script ran', async () => {
		assert.equal(await inside('web', 'pnpm --version'), '10.30.0');
		assert.equal(await inside('web', 'head -c 4 "$(node -p \'require.resolve("esbuild/bin/esbuild")\')" | tail -c 3'), 'ELF');
	});
	test('changes on the host arrive: a library edit, a new file, a file that is gone', async () => {
		writeFileSync(join(root, 'libs/shared/src/index.js'), "export const greeting = 'edited';\n");
		await until('the edit', () => inside('web', 'grep edited /workspace/libs/shared/src/index.js'), 10);
		writeFileSync(join(root, 'apps/web/new file.txt'), '');
		await until('the new file', () => inside('web', 'ls "new file.txt"'), 10);
		renameSync(join(root, 'apps/web/new file.txt'), join(root, 'moved.txt'));
		await until('the file to go', () => inside('web', '! test -e "new file.txt" && echo gone'), 10);
	});
	test('what the container generates stays', async () => {
		await inside('web', 'echo x > generated.txt');
		await delay(3500);
		assert.equal(await inside('web', 'cat generated.txt; ls /workspace/libs/shared/dist'), 'x\nindex.js');
	});
	test('secrets, ignored files and other apps do not cross; the .env arrives as values', async () => {
		writeFileSync(join(root, 'apps/web/a.secret'), 'x');
		writeFileSync(join(root, 'apps/web/.npmrc'), 'x');
		await delay(3500);
		assert.equal(await inside('web', 'ls -d .env .npmrc a.secret /workspace/.npmrc /workspace/.git /workspace/apps/builder /host /var/run/docker.sock 2>/dev/null; echo $SECRET'), 'from-env');
	});
	test('the token is in no volume, no container and no output', async () => {
		const volumes = (await docker('volume', 'ls', '--quiet', '--filter', `name=^${name}-`)).split('\n').filter(Boolean);
		for (const volume of volumes) {
			assert.equal(await docker('run', '--rm', '--network', 'none', '--volume', `${volume}:/v:ro`, image, 'sh', '-c', `grep -rl ${TOKEN} /v || echo none`), 'none', volume);
		}
		const ids = (await docker('ps', '--all', '--quiet', '--filter', `label=dev.telperion.project=${name}`)).split('\n');
		assert.ok(!(await docker('inspect', ...ids)).includes(TOKEN));
		assert.ok(!JSON.stringify(output).includes(TOKEN));
	});
	test('an app container has no rights and writes only to its own volume', async () => {
		const status = await inside('web', 'id -u; grep -E "CapEff|CapBnd|NoNewPrivs" /proc/self/status');
		assert.match(status, /^1000\nCapEff:\t0+\nCapBnd:\t0+\nNoNewPrivs:\t1$/m);
		assert.equal(await inside('web', 'for d in /etc /usr/local/bin /opt/pnpm /workspace/node_modules node_modules; do touch $d/x 2>/dev/null && echo $d; done; echo end'), 'end');
	});
	test('egress none: no connection and no name; public: no private address', async () => {
		assert.notEqual(await connect('web', '1.1.1.1', 443), 'open');
		assert.notEqual(await connect('web', 'example.com', 443), 'open');
		assert.equal(await connect('builder', 'example.com', 443), 'open');
		const gateway = await docker('inspect', '--format', '{{range .NetworkSettings.Networks}}{{.Gateway}}{{end}}', container('web', 'net'));
		for (const host of [gateway, 'host.docker.internal', '172.17.0.1', '192.168.0.1', '10.0.0.1', '169.254.169.254']) {
			assert.notEqual(await connect('builder', host, port), 'open', host);
		}
	});
	test('ports are on 127.0.0.1; the debug port answers there and to no neighbour', async () => {
		const ports = await docker('port', container('web', 'net'));
		assert.deepEqual(ports.split('\n').map((line) => line.split('-> ')[1]).sort(), [`127.0.0.1:${port}`, `127.0.0.1:${port + 1}`]);
		assert.ok((await fetch(`http://127.0.0.1:${port + 1}/json/version`)).ok);
		const neighbour = (to) => docker('run', '--rm', '--network', `${name}-app-web`, image, 'node', '-e', CONNECT, 'web', String(to));
		assert.equal(await neighbour(3000), 'open');
		assert.notEqual(await neighbour(9229), 'open');
	});
	test('a service has the same address in the container of an app that uses it as on the host', async () => {
		await cli('infra');
		const url = `http://localhost:${port + 2}/`;
		await until('the service', async () => (await fetch(url)).ok, 30);
		assert.match(await docker('exec', container('builder'), 'node', '-e', 'fetch(process.argv[1]).then((r) => r.text()).then(console.log)', url), new RegExp(`"host":"localhost:${port + 2}"`));
		assert.notEqual(await connect('web', 'localhost', port + 2), 'open');
		assert.equal(await docker('port', `${name}-echo-net-1`), `8080/tcp -> 127.0.0.1:${port + 2}`);
	});
	test('the tunnel makes a service public, and stops', async () => {
		assert.equal(await cli('tunnel'), 'echo: https://echo.shop.pc.alice.dev.example.com');
		const visit = () => docker('exec', `${name}-frps-1`, 'wget', '-qO-', '--header', 'Host: echo.shop.pc.alice.dev.example.com', 'http://127.0.0.1:8080/');
		await until('the tunnel', visit, 30);
		assert.match(await visit(), /"host":"echo\.shop\.pc\.alice\.dev\.example\.com".*"x-forwarded-proto":"https"/);
		await cli('tunnel', 'stop');
		await assert.rejects(visit());
	});
	test('env writes the addresses of the tunnel, or of localhost without a dev.env', async () => {
		const path = join(root, 'apps/builder/.env');
		await cli('env');
		const [, secret] = /^ECHO_URL=https:\/\/echo\.shop\.pc\.alice\.dev\.example\.com\nWEB_URL=http:\/\/localhost:\d+\nSECRET=(.{43})\n$/.exec(readFileSync(path, 'utf8'));
		renameSync(join(root, 'dev.env'), join(root, 'dev.env.secret'));
		assert.ok(!(await cli('env')).includes(secret));
		assert.equal(readFileSync(path, 'utf8'), `ECHO_URL=http://localhost:${port + 2}\nWEB_URL=http://localhost:${port}\nSECRET=${secret}\n`);
	});
	test('infra stop keeps the data, reset deletes it; the apps run on', async () => {
		const left = async (kind) => (await docker(kind, 'ls', '--quiet', '--filter', `label=com.docker.compose.project=${name}`));
		await cli('infra', 'stop');
		assert.equal(await left('container'), '');
		assert.equal(await left('volume'), `${name}_data`);
		await cli('infra', 'reset');
		assert.equal(await left('volume'), '');
		assert.equal(await page(), 'hello');
	});
	test('a build is copied to the host, and one with a link is refused whole', async () => {
		writeFileSync(join(root, 'apps/builder/src/index.html'), 'two');
		await until('the new build', () => readFileSync(join(root, 'dist/builder/index.html'), 'utf8') === 'two', 20);
		await inside('builder', 'ln -s /workspace ../../dist/builder/link; echo three > ../../dist/builder/index.html');
		await until('the refusal', () => output.builder.includes('Not exported to dist/builder: "link" is not a regular file'), 20);
		assert.equal(readFileSync(join(root, 'dist/builder/index.html'), 'utf8'), 'two');
	});
	test('nothing starts before the firewall', async () => {
		await assert.rejects(docker('run', '--rm', '--network', 'none', '--read-only', image, 'timeout', '2', 'run-app', 'serve'));
	});
	test('a script that is missing and an unknown app are named', async () => {
		await assert.rejects(cli('run', 'web', 'nope'), /has no script "nope"/);
		await assert.rejects(cli('run', 'nope'), /Unknown app "nope"/);
	});
	test('stop ends one app and leaves the other', async () => {
		await cli('stop', 'web');
		await runs.web;
		assert.equal(await docker('ps', '--quiet', '--filter', `name=${name}-main-web-`), '');
		assert.equal((await docker('ps', '--quiet', '--filter', `name=${name}-main-builder-`)).split('\n').length, 3);
	});
	test('recreate deletes a running app with its export and its copy of the source', async () => {
		await cli('recreate', 'builder');
		await runs.builder;
		assert.equal(await docker('ps', '--all', '--quiet', '--filter', `label=dev.telperion.project=${name}`, '--filter', 'label=dev.telperion.app=builder'), '');
		assert.equal(await docker('volume', 'ls', '--quiet', '--filter', `name=${name}-main_builder`), '');
	});
	test('another script can run, and its build is copied when it finished', async () => {
		await cli('run', 'builder', 'build');
		assert.equal(readFileSync(join(root, 'dist/builder/index.html'), 'utf8'), 'built once');
	});
})));
