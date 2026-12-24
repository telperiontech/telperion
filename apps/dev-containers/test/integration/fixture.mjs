// A small pnpm workspace for the integration test: two apps, a library they use as built `dist`, and a dependency with an
// install script (esbuild). pnpm-lock.yaml next to this file belongs to these manifests.

import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const HERE = import.meta.dirname;

const SERVER = `import { createServer } from 'node:http';
import { greeting } from '@fixture/shared';
createServer((_request, response) => response.end(greeting)).listen(Number(process.env.PORT), '0.0.0.0', () => console.log('listening'));
`;
const WATCH = `import { cpSync, mkdirSync, watch } from 'node:fs';
const build = () => { mkdirSync('../../dist/builder', { recursive: true }); cpSync('src', '../../dist/builder', { recursive: true }); };
build();
watch('src', { recursive: true }, build);
`;

export const files = ({ name, port, linker }) => ({
	'.gitignore': 'node_modules/\ndist/\n.env\n*.secret\n',
	'.npmrc': `node-linker=${linker}\n`,
	'package.json': { name: 'fixture', private: true, packageManager: 'pnpm@10.30.0', engines: { node: '>=22' }, pnpm: { onlyBuiltDependencies: ['esbuild'] } },
	'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n  - 'libs/*'\n",
	'dev-containers.json': {
		name,
		registry: { host: 'registry.example.com', scope: '@example', tokenEnv: 'FIXTURE_TOKEN' },
		apps: {
			web: { ports: [`${port}:3000`], debugPorts: [`${port + 1}:9229`], envFile: 'apps/web/.env', env: { PORT: '3000' } },
			builder: { egress: 'public', export: { from: 'dist/builder' } },
		},
	},
	'apps/web/package.json': {
		name: '@fixture/web', version: '0.0.0', private: true, type: 'module',
		scripts: { serve: 'dev-container-only && pnpm --filter @fixture/shared build && node --inspect=0.0.0.0:9229 --watch server.mjs' },
		dependencies: { '@fixture/shared': 'workspace:*' }, devDependencies: { esbuild: '0.28.1' },
	},
	'apps/web/server.mjs': SERVER,
	'apps/web/.env': 'SECRET=from-env\n',
	'apps/builder/package.json': { name: '@fixture/builder', version: '0.0.0', private: true, type: 'module', scripts: { serve: 'dev-container-only && node watch.mjs', build: 'node build.mjs' } },
	'apps/builder/watch.mjs': WATCH,
	'apps/builder/build.mjs': "import { mkdirSync, writeFileSync } from 'node:fs';\nmkdirSync('../../dist/builder', { recursive: true });\nwriteFileSync('../../dist/builder/index.html', 'built once');\n",
	'apps/builder/src/index.html': 'one',
	'libs/shared/package.json': {
		name: '@fixture/shared', version: '0.0.0', private: true, type: 'module', exports: './dist/index.js',
		scripts: { build: 'node -e "fs.cpSync(\'src\', \'dist\', { recursive: true })"' },
	},
	'libs/shared/src/index.js': "export const greeting = 'hello';\n",
});

/** Writes the workspace into a new folder, with the bootstrap file, and makes it a git repository */
export function createFixture(options) {
	const root = mkdtempSync(join(tmpdir(), 'dev-containers-'));
	// mkdtemp makes it private, and on Linux the containers' user may be another one than this
	chmodSync(root, 0o755);
	Object.entries(files(options)).forEach(([path, content]) => {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content, null, '\t'));
	});
	copyFileSync(join(HERE, 'pnpm-lock.yaml'), join(root, 'pnpm-lock.yaml'));
	copyFileSync(join(HERE, '../../bootstrap/dev.mjs'), join(root, 'dev.mjs'));
	execFileSync('git', ['init', '--quiet', root]);
	return root;
}
