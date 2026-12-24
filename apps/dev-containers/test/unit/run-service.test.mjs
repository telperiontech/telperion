// run-service, in the image: node --test test/unit/run-service.test.mjs

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const PORT = 4000;
const DEBUG_PORT = 4090;
const URL = `http://127.0.0.1:${PORT}`;
/** Like a Nest service with shutdown hooks: it handles the signals, and ends when its connections have */
const SERVICE = `const server = require('http').createServer(({ url }, response) => {
	if (url === '/pause') { debugger; }
	response.write(String(process.pid));
	if (url !== '/stream') { response.end(); }
}).listen(${PORT}, '127.0.0.1');
['SIGTERM', 'SIGINT', 'SIGHUP'].forEach((signal) => process.on(signal, () => server.close(() => { console.log('closed in order'); process.exit(); })));`;

const answers = () => fetch(URL, { headers: { connection: 'close' }, signal: AbortSignal.timeout(500) }).then((response) => response.text(), () => null);

async function until(what, check) {
	for (const end = Date.now() + 10_000; Date.now() < end; await delay(20)) {
		if (await check()) {
			return;
		}
	}
	throw new Error(`Timed out: ${what}`);
}

/** Starts a command, killed at the end of the test; its process, output and end */
function start(t, command, args, options) {
	const child = spawn(command, args, options);
	const run = { child, output: '', ended: once(child, 'close').then(([code, signal]) => code ?? signal) };
	[child.stdout, child.stderr].forEach((stream) => stream?.on('data', (chunk) => { run.output += chunk; }));
	t.after(async () => {
		child.kill('SIGKILL');
		await run.ended;
		await until('the port to be free', async () => await answers() === null);
	});
	return run;
}

async function startService(t, command = 'run-service', prefix = []) {
	const run = start(t, command, [...prefix, `--inspect=127.0.0.1:${DEBUG_PORT}`, '-e', SERVICE]);
	await until('the service', answers);
	return run;
}

/** Pauses the service at a breakpoint, with a debugger attached */
async function pause(t) {
	const [{ webSocketDebuggerUrl }] = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
	const debug = new WebSocket(webSocketDebuggerUrl);
	t.after(() => debug.close());
	await once(debug, 'open');
	const received = (matches) => new Promise((resolve) => debug.addEventListener('message', ({ data }) => matches(JSON.parse(data)) && resolve()));
	const enabled = received(({ id }) => id === 1);
	const paused = received(({ method }) => method === 'Debugger.paused');
	debug.send(JSON.stringify({ id: 1, method: 'Debugger.enable' }));
	await enabled;
	fetch(`${URL}/pause`).catch(() => {});
	await paused;
}

/** Leaves a stream open, as an SSE client does */
const openStream = async () => {
	const reader = (await fetch(`${URL}/stream`)).body.getReader();
	await reader.read();
	reader.read().catch(() => {});
};

const HELD = { 'paused at a breakpoint': pause, 'with an open stream': openStream };
/** Its end, or "still running" */
const endWithin = ({ ended }, ms) => Promise.race([ended, delay(ms, 'still running', { ref: false })]);

Object.entries(HELD).forEach(([state, hold]) => {
	test(`a service ${state} does not end on SIGTERM by itself`, async (t) => {
		const run = await startService(t, process.execPath);
		await hold(t);
		run.child.kill();
		assert.equal(await endWithin(run, 1000), 'still running');
	});
	['SIGTERM', 'SIGHUP'].forEach((signal) => test(`${signal} ends a service ${state} at once, before run-service itself`, async (t) => {
		const run = await startService(t);
		await hold(t);
		run.child.kill(signal);
		assert.equal(await endWithin(run, 1000), { SIGTERM: 143, SIGHUP: 129 }[signal]);
		assert.equal(await answers(), null);
	}));
	test(`Ctrl+C ends a service ${state} after a while`, async (t) => {
		const run = await startService(t);
		await hold(t);
		run.child.kill('SIGINT');
		assert.equal(await endWithin(run, 1000), 'still running');
		assert.equal(await endWithin(run, 3000), 130);
		assert.equal(await answers(), null);
	});
	test(`a service ${state} ends when run-service is killed`, async (t) => {
		const run = await startService(t);
		await hold(t);
		run.child.kill('SIGKILL');
		assert.equal(await run.ended, 'SIGKILL');
		await until('the port to be free', async () => await answers() === null);
	});
});

test('on Ctrl+C the service shuts down in order', async (t) => {
	const run = await startService(t);
	// A terminal sends it to both
	process.kill(Number(await answers()), 'SIGINT');
	run.child.kill('SIGINT');
	assert.equal(await endWithin(run, 1000), 130);
	assert.match(run.output, /closed in order/);
});
test('started by a shell with exec, as nest does, the shell becomes run-service', async (t) => {
	const run = start(t, 'sh', ['-c', `exec run-service --inspect=127.0.0.1:${DEBUG_PORT} -e "$SERVICE"`], { env: { ...process.env, SERVICE } });
	await until('the service', answers);
	await pause(t);
	run.child.kill();
	assert.equal(await endWithin(run, 1000), 143);
	assert.equal(await answers(), null);
});
test('arguments, stdin and the exit code pass through', async (t) => {
	const run = start(t, 'run-service', ['--enable-source-maps', '-e', 'process.stdin.on("data", (data) => console.log(JSON.stringify([String(data), process.execArgv[0], ...process.argv.slice(1)]))).on("end", () => process.exit(7))', '--', 'a b', '$c']);
	run.child.stdin.end('typed');
	assert.equal(await run.ended, 7);
	assert.deepEqual(JSON.parse(run.output), ['typed', '--enable-source-maps', 'a b', '$c']);
});
test('a service that is killed by something else is reported as a shell does', async (t) => {
	const run = start(t, 'run-service', ['-e', 'process.kill(process.pid, "SIGKILL")']);
	assert.equal(await run.ended, 137);
});
