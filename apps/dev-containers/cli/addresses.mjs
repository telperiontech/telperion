// Where the apps and services are for a browser: on this machine's localhost or, for a developer with a dev.env, behind the
// tunnel. An app without a subdomain stays on localhost either way.

import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

import { localFile } from './checkout.mjs';
import { DevError } from './errors.mjs';

const DNS_LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const placeholder = (name, kind) => `DEV_${name.toUpperCase().replaceAll('-', '_')}_${kind}`;

/**
 * Who the tunnel is for, from dev.env. The token is checked and never returned.
 * @returns {{ file: string, user: string, device: string, base: string } | undefined} undefined without a tunnel or a dev.env
 */
export function readIdentity(root, { tunnel }) {
	const file = tunnel && localFile(root, tunnel.identity);
	if (!file) {
		return undefined;
	}
	const env = parseEnv(readFileSync(file, 'utf8'));
	const problems = [
		...['FRP_GATE_USER', 'DEV_DEVICE'].filter((key) => !DNS_LABEL.test(env[key] ?? '')).map((key) => `${key} must be a lowercase DNS label (a-z, 0-9, -)`),
		...['FRP_GATE_TOKEN'].filter((key) => !env[key]).map((key) => `${key} is empty`),
	];
	if (problems.length) {
		throw new DevError(`${file}:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
	}
	return { file, user: env.FRP_GATE_USER, device: env.DEV_DEVICE, base: `${env.DEV_DEVICE}.${env.FRP_GATE_USER}.${tunnel.zone}` };
}

/** Everything with an address: the first subdomain goes by the name of its app or service, each further one by its own, with - for a dot */
export const endpointsOf = ({ apps, services }) => [...Object.values(apps), ...Object.values(services)]
	.filter(({ ports }) => ports.length)
	.flatMap(({ name, ports: [port], subdomains: [subdomain, ...others] }) => [
		{ name, target: name, port, subdomain },
		...others.map((other) => ({ name: other.replaceAll('.', '-'), target: name, port, subdomain: other })),
	]);

const domainOf = (subdomain, base) => [subdomain, base].filter(Boolean).join('.');

/** The endpoints that the tunnel makes public, with their domain */
export const tunnelled = (config, { base }) => endpointsOf(config).filter(({ subdomain }) => subdomain !== undefined)
	.map((endpoint) => ({ ...endpoint, domain: domainOf(endpoint.subdomain, base) }));

/** @returns {Map<string, string>} what the `${DEV_...}` placeholders of a template stand for */
export function placeholdersOf(config, identity) {
	const domains = new Map(identity && tunnelled(config, identity).map(({ name, domain }) => [name, domain]));
	return new Map(endpointsOf(config).flatMap(({ name, port }) => {
		const url = new URL(domains.has(name) ? `https://${domains.get(name)}` : `http://localhost:${port.host}`);
		return [[placeholder(name, 'URL'), url.origin], [placeholder(name, 'HOST'), url.host]];
	}));
}
