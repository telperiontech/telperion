// The three containers of an app, as a Compose definition. One app at a time goes to Compose, over stdin; all apps of a
// checkout are one Compose project (one stack in Docker Desktop).
//
//   <app>-net      the app's network: published ports (127.0.0.1 only) and the firewall; the only one with NET_ADMIN
//   <app>-source   mirrors the app's source from the checkout, one way; no network
//   <app>-app      the dev server or watchers; the only container that runs project and dependency code

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

import { appNetwork, LABELS, labelsOf } from './docker.mjs';
import { DevError } from './errors.mjs';
import { packagesOf, sourcePaths } from './workspace.mjs';

/** The folders in node_modules that tools write to. They are kept in the app's volume; node_modules itself is read-only. */
const TOOL_FOLDERS = ['.cache', '.vite', '.vite-temp', '.astro', '.tmp'];

const inFolder = (dir, name) => dir === '.' ? name : `${dir}/${name}`;
export const modulesOf = (dir) => inFolder(dir, 'node_modules');

/** What the dependency volume must hold as mount points, for any app */
export const mountPoints = (packages) => packages.flatMap(({ dir }) => TOOL_FOLDERS.map((name) => `${modulesOf(dir)}/${name}`));

export const workspaceVolume = (app) => `${app}-workspace`;

const publish = ({ host, container }) => `127.0.0.1:${host}:${container}`;

function environmentOf(root, { name, envFile, env }) {
	if (envFile && !existsSync(join(root, envFile))) {
		throw new DevError(`${name} needs ${envFile}, which does not exist. The "env" command writes the files of "envTemplates".`);
	}
	// Parsed as Node and dotenv do; Compose's own env_file would expand a $ in a value
	return { ...(envFile && parseEnv(readFileSync(join(root, envFile), 'utf8'))), ...env };
}

/** The ports of the services the app uses, as on the developer's machine (image/bin/forward-ports) */
const forwardsOf = ({ services }, { uses }) => uses.flatMap((name) => services[name].ports.map(({ host, container }) => ({ port: host, host: name, to: container })));

/**
 * @param context what main.mjs knows about the checkout
 * @param app an app of the normalized config
 * @param script the package.json script to start
 * @param dependencies the name of the dependency volume
 */
export function composeDefinition(context, app, script, dependencies) {
	const { root, image, project, checkout, config, packages } = context;
	const { own, all } = packagesOf(app, packages);
	const [net, source, server] = ['net', 'source', 'app'].map((part) => `${app.name}-${part}`);
	// The root's node_modules belongs to no package folder but is every package's
	const toolFolders = [...new Set(['.', ...own.map(({ dir }) => dir)])].flatMap((dir) => TOOL_FOLDERS.map((name) => `${modulesOf(dir)}/${name}`));
	const container = (part) => ({
		image,
		pull_policy: 'never',
		init: true,
		read_only: true,
		user: 'node',
		cap_drop: ['ALL'],
		security_opt: ['no-new-privileges:true'],
		restart: 'no',
		stop_grace_period: '5s',
		labels: labelsOf(context, app, part),
	});
	const healthcheck = { test: ['CMD', 'test', '-e', '/tmp/ready'], start_period: '60s', start_interval: '200ms', interval: '60s' };
	const workspace = { type: 'volume', source: workspaceVolume(app.name), target: '/workspace' };
	const fromDependencies = (subpath, target) => ({ type: 'volume', source: 'dependencies', target, read_only: true, volume: { subpath } });

	return {
		name: project,
		services: {
			[net]: {
				...container('net'),
				user: 'root',
				cap_add: ['NET_ADMIN'],
				command: ['confine-network'],
				environment: { EGRESS: app.egress, DEBUG_PORTS: app.debugPorts.map((port) => port.container).join(' ') },
				ports: [...app.ports, ...app.debugPorts].map(publish),
				tmpfs: ['/tmp', '/run'],
				healthcheck,
				mem_limit: '64m',
				networks: { app: { aliases: [app.name] } },
			},
			[source]: {
				...container('source'),
				command: ['mirror-source'],
				environment: { MIRROR_PATHS: JSON.stringify(sourcePaths(root, app, packages, config.shared)), TOOL_FOLDERS: JSON.stringify(toolFolders.map((path) => `.tools/${path}`)) },
				network_mode: 'none',
				tmpfs: ['/tmp'],
				healthcheck,
				mem_limit: '256m',
				volumes: [{ type: 'bind', source: root, target: '/host', read_only: true }, workspace],
			},
			[server]: {
				...container('app'),
				command: ['run-app', script],
				working_dir: app.cwd === '.' ? '/workspace' : `/workspace/${app.cwd}`,
				network_mode: `service:${net}`,
				depends_on: { [net]: { condition: 'service_healthy' }, [source]: { condition: 'service_healthy' } },
				// A terminal, for colours and the dev server's keyboard shortcuts
				tty: true,
				stdin_open: true,
				environment: { HOME: '/tmp/home', npm_config_update_notifier: 'false', NG_CLI_ANALYTICS: 'false', ...environmentOf(root, app), FORWARD_PORTS: JSON.stringify(forwardsOf(config, app)) },
				tmpfs: ['/tmp:mode=1777'],
				mem_limit: app.memory,
				pids_limit: 1024,
				volumes: [
					workspace,
					fromDependencies('.toolchain', '/opt/pnpm'),
					...[...new Set(['.', ...all.map(({ dir }) => dir)])].map((dir) => fromDependencies(modulesOf(dir), `/workspace/${modulesOf(dir)}`)),
					...toolFolders.map((path) => ({ ...workspace, target: `/workspace/${path}`, volume: { subpath: `.tools/${path}` } })),
				],
			},
		},
		volumes: {
			dependencies: { external: true, name: dependencies },
			[workspaceVolume(app.name)]: { labels: { [LABELS.project]: config.name, [LABELS.checkout]: checkout, [LABELS.app]: app.name } },
		},
		networks: { app: { external: true, name: appNetwork(config.name, app.name) } },
	};
}

/** Compose expands $ in what it reads, so every one is doubled */
export const serialize = (definition) => JSON.stringify(definition).replaceAll('$', '$$$$');
