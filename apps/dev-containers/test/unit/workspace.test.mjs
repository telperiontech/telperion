import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';

import { composeDefinition, serialize } from '../../cli/compose.mjs';
import { readConfig } from '../../cli/config.mjs';
import { dependencyVolume, installRequest, registryToken } from '../../cli/dependencies.mjs';
import { packagesOf, readPackages, sourcePaths, yamlList, yamlTrueKeys } from '../../cli/workspace.mjs';

/** A checkout with these files; objects are written as JSON */
function checkout(files) {
	const root = mkdtempSync(join(tmpdir(), 'checkout-'));
	Object.entries({
		'package.json': { name: 'root', packageManager: 'pnpm@10.0.0', pnpm: { onlyBuiltDependencies: ['esbuild'] } },
		'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n  - \"libs/**\"\n  - e2e # tests\n  - '!libs/skipped'\nonlyBuiltDependencies: [sharp]\n",
		'pnpm-lock.yaml': 'lock',
		'tsconfig.base.json': {},
		'README.md': '',
		'apps/web/package.json': { name: '@x/web', dependencies: { '@x/ui': 'workspace:*' } },
		'apps/api/package.json': { name: '@x/api' },
		'libs/ui/package.json': { name: '@x/ui', devDependencies: { '@x/core': '*' } },
		'libs/core/package.json': { name: '@x/core', peerDependencies: { '@x/ui': '*' } },
		'libs/skipped/package.json': { name: '@x/skipped' },
		'libs/ui/node_modules/dep/package.json': { name: 'dep' },
		'e2e/package.json': { name: 'e2e' },
		...files,
	}).forEach(([path, content]) => {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content));
	});
	return root;
}
const config = (apps, rest = {}) => ({ 'dev-containers.json': { name: 'shop', apps, ...rest } });
const read = (files) => {
	const root = checkout(files);
	const packages = readPackages(root);
	return { root, packages, config: readConfig(root, packages), image: 'image@sha256:1', checkout: 'main', project: 'shop-main' };
};
const define = (context, app) => composeDefinition(context, context.config.apps[app], 'serve', 'deps');

describe('pnpm-workspace.yaml', () => {
	test('lists in both forms', () => {
		assert.deepEqual(yamlList('a: 1\npackages:\n  - "x/*"\n\n  # no\n- y\nb:\n  - z\n', 'packages'), ['x/*', 'y']);
		assert.deepEqual(yamlList("packages: ['x', \"y\"]\n", 'packages'), ['x', 'y']);
		assert.deepEqual(yamlList('b: 1\n', 'packages'), []);
	});
	test('refuses what it does not understand', () => assert.throws(() => yamlList('packages: &x foo\n', 'packages'), /plain list/));
	test('allowed builds', () => assert.deepEqual(yamlTrueKeys("allowBuilds:\n  esbuild: true\n  '@swc/core': true # yes\n  bad: false\nother:\n  no: true\n", 'allowBuilds'), ['esbuild', '@swc/core']));
	test('packages: globs, exclusions, no node_modules', () =>
		assert.deepEqual(readPackages(checkout({})).map(({ dir }) => dir).sort(), ['.', 'apps/api', 'apps/web', 'e2e', 'libs/core', 'libs/ui']));
});

describe('config', () => {
	const refusals = {
		'an unknown key': [{ web: { port: 1 } }, /apps\.web: has an unknown key "port"/],
		'a port out of range': [{ web: { ports: [70000] } }, /apps\.web\.ports\[0\]: must be at most/],
		'a port on another address': [{ web: { ports: ['0.0.0.0:80:80'] } }, /does not match/],
		'a path out of the checkout': [{ web: { paths: ['../other'] } }, /apps\.web\.paths\[0\]: does not match/],
		'an absolute path': [{ web: { envFile: '/etc/passwd' } }, /does not match/],
		'a Windows path': [{ web: { envFile: 'C:\\x' } }, /does not match/],
		'an egress that does not exist': [{ web: { egress: 'all' } }, /must be one of: none, public/],
		'an app name that is no container name': [{ 'We b': {} }, /does not match/],
		'a folder that does not exist': [{ web: { paths: ['apps/nope'] } }, /nothing matches apps\/nope/],
		'an app without a folder': [{ shop: {} }, /no workspace folder/],
	};
	Object.entries(refusals).forEach(([name, [apps, message]]) => test(`refuses ${name}`, () => assert.throws(() => read(config(apps)), message)));
	test('fills in the defaults', () => {
		const { web } = read(config({ web: { ports: [1, '2:3'] } })).config.apps;
		assert.deepEqual([web.paths, web.cwd, web.script, web.egress, web.memory], [['apps/web'], 'apps/web', 'serve', 'none', '3g']);
		assert.deepEqual(web.ports, [{ host: 1, container: 1 }, { host: 2, container: 3 }]);
	});
});

describe('source', () => {
	test('an app gets its folders and what they depend on, nothing of the other apps', () => {
		const { root, packages, config: { apps } } = read(config({ web: {}, api: {} }));
		assert.deepEqual(sourcePaths(root, apps.web, packages, ['docs']).sort(), ['apps/web', 'docs', 'libs/core', 'libs/ui', 'package.json', 'pnpm-workspace.yaml', 'tsconfig.base.json']);
		assert.deepEqual(packagesOf(apps.api, packages).all.map(({ dir }) => dir), ['apps/api']);
	});
	test('several packages and globs', () => {
		const { packages, config: { apps } } = read(config({ all: { paths: ['apps/*'] } }));
		assert.deepEqual(packagesOf(apps.all, packages).own.map(({ dir }) => dir).sort(), ['apps/api', 'apps/web']);
	});
});

describe('containers', () => {
	const context = read({ ...config({ web: { ports: [10], debugPorts: ['21:20'], envFile: 'apps/web/.env', env: { B: 'over' } } }), 'apps/web/.env': 'A="pa$$ $HOME"\nB=file\n' });
	const { services } = define(context, 'web');

	test('no container is privileged, sees Docker or writes to the host', () => {
		Object.entries(services).forEach(([name, service]) => {
			assert.deepEqual(service.cap_drop, ['ALL'], name);
			assert.deepEqual(service.security_opt, ['no-new-privileges:true']);
			assert.equal(service.read_only, true);
			assert.equal(service.privileged, undefined);
			(service.volumes ?? []).filter(({ type }) => type === 'bind').forEach((mount) => assert.deepEqual([name, mount.source, mount.read_only], ['web-source', context.root, true]));
		});
		assert.deepEqual(Object.entries(services).filter(([, { cap_add }]) => cap_add).map(([name]) => name), ['web-net']);
		assert.equal(services['web-app'].user, 'node');
		assert.equal(services['web-source'].network_mode, 'none');
	});
	test('ports are published on this machine only', () => assert.deepEqual(services['web-net'].ports, ['127.0.0.1:10:10', '127.0.0.1:21:20']));
	test('the firewall knows the debug ports as the container has them', () => assert.equal(services['web-net'].environment.DEBUG_PORTS, '20'));
	test('.env arrives as values, and env wins', () => {
		assert.equal(services['web-app'].environment.A, 'pa$$ $HOME');
		assert.equal(services['web-app'].environment.B, 'over');
		assert.ok(serialize({ a: 'pa$$ $HOME' }).includes('pa$$$$ $$HOME'));
	});
	test('node_modules of every package it uses, read-only', () => assert.deepEqual(
		services['web-app'].volumes.filter(({ source, read_only: readOnly }) => source === 'dependencies' && readOnly).map(({ target }) => target).sort(),
		['/opt/pnpm', '/workspace/apps/web/node_modules', '/workspace/libs/core/node_modules', '/workspace/libs/ui/node_modules', '/workspace/node_modules']));
	test('a missing .env is named', () => assert.throws(() => define(read(config({ web: { envFile: 'apps/web/.env' } })), 'web'), /needs apps\/web\/\.env/));
});

describe('dependencies', () => {
	const request = (files) => {
		const { root, config: normalized, packages } = read({ ...config({}), ...files });
		return installRequest(root, normalized, packages);
	};
	test('allowed install scripts of both files', () => assert.deepEqual(request({}).builds, ['esbuild', 'sharp']));
	test('a credential in .npmrc stays out', () => assert.equal(request({ '.npmrc': 'node-linker=hoisted\n//r.example.com/:_authToken=abc\n_password=x\n' }).files['.npmrc'].trim(), 'node-linker=hoisted'));
	test('the volume follows the lockfile, not the scripts of a package.json', () => {
		const volume = (files) => dependencyVolume('shop', request(files));
		assert.equal(volume({}), volume({ 'apps/web/package.json': { name: '@x/web', scripts: { a: 'b' } } }));
		assert.notEqual(volume({}), volume({ 'pnpm-lock.yaml': 'other' }));
		assert.notEqual(volume({}), volume({ '.npmrc': 'node-linker=hoisted' }));
	});
	test('the token: only the line of the registry', () => {
		const npmrc = '//other.example.com/:_authToken=no\n//r.example.com/:_authToken=yes=\n';
		assert.equal(registryToken({ host: 'r.example.com' }, { env: {}, npmrc }), 'yes=');
		assert.equal(registryToken({ host: 'r.example.com', tokenEnv: 'T' }, { env: { T: 'env' }, npmrc }), 'env');
		assert.equal(registryToken({ host: 'r.example.com' }, { env: { X: 'x' }, npmrc: '//r.example.com/:_authToken=${X}' }), 'x');
		assert.equal(registryToken({ host: 'none.example.com' }, { env: {}, npmrc }), undefined);
		assert.equal(registryToken(undefined, { env: {}, npmrc }), undefined);
	});
});
