// The commands around the project's Compose file: `infra` and `tunnel`.

import { join } from 'node:path';

import { readIdentity, tunnelled } from './addresses.mjs';
import { serialize } from './compose.mjs';
import { docker, ensureNetworks, quiet, read, words } from './docker.mjs';
import { DevError } from './errors.mjs';
import { infrastructureDefinition } from './infrastructure.mjs';

function projectArguments({ root, config }) {
	if (!config.infrastructure) {
		throw new DevError('dev-containers.json names no "infrastructure" file');
	}
	return ['compose', '--project-name', config.name, '-f', join(root, config.infrastructure)];
}

/** Runs Compose on the project's file, with what dev-containers.json adds to it on top */
async function compose(context, identity, ...args) {
	const project = projectArguments(context);
	// The file can use the image for a firewall of its own (README.md)
	const env = { DEV_CONTAINERS_IMAGE: context.image };
	const composed = JSON.parse(await read([...project, '--profile', '*', 'config', '--format', 'json'], { env }));
	const definition = infrastructureDefinition(context.config, composed, identity);
	await ensureNetworks(context.config, Object.keys(context.config.apps));
	await docker([...project, '-f', '-', ...args], { stdin: serialize(definition), env });
}

/** --remove-orphans: the tunnel is not in the project's file. The apps' networks are external, so they stay. */
const takeDown = (context, ...options) => docker([...projectArguments(context), '--profile', '*', 'down', '--remove-orphans', ...options]);

const INFRA = {
	start: (context) => compose(context, readIdentity(context.root, context.config), 'up', '-d', '--remove-orphans'),
	stop: (context) => takeDown(context),
	reset: (context) => takeDown(context, '--volumes'),
};

const TUNNEL = {
	async start(context) {
		const { root, config } = context;
		const identity = readIdentity(root, config);
		if (!identity) {
			throw new DevError(config.tunnel ? `There is no ${config.tunnel.identity}, which says whose tunnel it is` : 'dev-containers.json has no "tunnel"');
		}
		await compose(context, identity, 'up', '-d', '--no-deps', 'frpc');
		tunnelled(config, identity).forEach(({ name, domain }) => console.log(`${name}: https://${domain}`));
	},
	async stop({ config }) {
		await Promise.all(words(await quiet('ps', '--quiet', '--filter', `label=com.docker.compose.project=${config.name}`, '--filter', 'label=com.docker.compose.service=frpc'))
			.map((container) => docker(['stop', container])));
	},
};

/** A command whose first argument names what to do; `start` without one */
const actions = (command, parts) => (context, action = 'start') => {
	if (!Object.hasOwn(parts, action)) {
		throw new DevError(`${command} has no "${action}". There are: ${Object.keys(parts).join(', ')}`);
	}
	return parts[action](context);
};

export const infraCommands = { infra: actions('infra', INFRA), tunnel: actions('tunnel', TUNNEL) };
