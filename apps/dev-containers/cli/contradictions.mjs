// What the schema cannot say about dev-containers.json: how its parts fit together.

import { endpointsOf } from './addresses.mjs';

const repeated = (values) => [...new Set(values.filter((value, index) => values.indexOf(value) !== index))];

/** @returns {string[]} the problems of a normalized config; empty when there are none */
export function contradictionsOf({ apps, services, tunnel, infrastructure }) {
	const appList = Object.values(apps);
	const serviceNames = Object.keys(services);
	const tunnelled = [...appList, ...Object.values(services)].filter(({ subdomains }) => subdomains.length);
	const endpoints = endpointsOf({ apps, services });
	const hostPorts = (service) => services[service]?.ports.map(({ host }) => host) ?? [];

	return [
		...serviceNames.filter(() => !infrastructure).map((name) => `services.${name}: there is no "infrastructure" file with it`),
		...serviceNames.filter((name) => Object.hasOwn(apps, name)).map((name) => `services.${name}: an app has this name too`),
		...tunnelled.filter(() => !tunnel).map(({ name }) => `${name}: "subdomain" needs a "tunnel"`),
		...tunnelled.filter(({ ports }) => !ports.length).map(({ name }) => `${name}: "subdomain" needs "ports"`),
		...repeated(endpoints.map(({ subdomain }) => subdomain).filter((subdomain) => subdomain !== undefined)).map((subdomain) => `the subdomain "${subdomain}" is there more than once`),
		...repeated(endpoints.map(({ name }) => name)).map((name) => `"${name}" names two addresses: an app or service, and a further subdomain`),
		...appList.flatMap(({ name, uses }) => uses.filter((service) => !Object.hasOwn(services, service)).map((service) => `apps.${name}.uses: there is no service "${service}"`)),
		...appList.filter(({ uses, egress }) => uses.length && egress === 'none').map(({ name }) => `apps.${name}: "uses" needs "egress": "public", as the firewall lets no connection out`),
		...appList.flatMap(({ name, uses, ports, debugPorts }) => repeated([...ports, ...debugPorts].map(({ container }) => container).concat(uses.flatMap(hostPorts)))
			.map((port) => `apps.${name}: its container needs port ${port} twice, counting the services it uses`)),
	];
}
