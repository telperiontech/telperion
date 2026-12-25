import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { placeholdersOf, readIdentity } from '../../cli/addresses.mjs';
import { composeDefinition } from '../../cli/compose.mjs';
import { readConfig } from '../../cli/config.mjs';
import { frpcConfig, infrastructureDefinition } from '../../cli/infrastructure.mjs';
import { readPackages } from '../../cli/workspace.mjs';
import { folder } from './checkout-fixture.mjs';

const TUNNEL = { server: 'gate.example.com:7000', zone: 'dev.example.com' };
const APPS = { web: { ports: [4000], subdomain: '' }, api: { ports: ['4010:3000', 4011], subdomain: ['api', 'npm'], egress: 'public', uses: ['idp', 'postgres'] } };
const SERVICES = { idp: { ports: ['4013:8080'], subdomain: 'idp' }, postgres: { ports: ['4030:5432'] } };
const COMPOSED = { services: { idp: { networks: { back: null } }, postgres: { network_mode: 'service:postgres-net' }, 'postgres-net': { networks: { default: null } } } };
const DEV_ENV = 'FRP_GATE_USER=alice\nDEV_DEVICE=pc\nFRP_GATE_TOKEN=token-that-must-not-leak\n';

const read = ({ apps = APPS, files = {}, ...rest } = {}) => {
	const root = folder({
		'package.json': {}, 'pnpm-workspace.yaml': "packages: ['apps/*']\n", 'apps/web/package.json': { name: 'web' }, 'apps/api/package.json': { name: 'api' },
		'infra.yml': '', '.workspace/dev.env': DEV_ENV,
		'dev-containers.json': { name: 'shop', infrastructure: 'infra.yml', services: SERVICES, tunnel: TUNNEL, ...rest, apps }, ...files,
	});
	const packages = readPackages(root);
	const config = readConfig(root, packages);
	return { root, packages, config, identity: readIdentity(root, config), image: 'i', checkout: 'main', project: 'shop-main' };
};

describe('config', () => {
	const app = (changes) => ({ apps: { ...APPS, api: { ...APPS.api, ...changes } } });
	const refusals = {
		'an unknown service': [app({ uses: ['redis'] }), /apps\.api\.uses: there is no service "redis"/],
		'a service without a way out': [app({ egress: 'none' }), /apps\.api: "uses" needs "egress": "public"/],
		'a subdomain without a tunnel': [{ tunnel: undefined }, /"subdomain" needs a "tunnel"/],
		'a subdomain without a port': [app({ ports: [] }), /api: "subdomain" needs "ports"/],
		'a subdomain that is taken': [app({ subdomain: 'idp' }), /the subdomain "idp" is there more than once/],
		'an address that is taken': [app({ subdomain: ['a', 'web'] }), /"web" names two addresses/],
		'two names with one placeholder': [app({ subdomain: ['a', 'b.c', 'b-c'] }), /"b-c" names two addresses/],
		'a subdomain with an empty part': [app({ subdomain: 'a..b' }), /apps\.api\.subdomain: does not match/],
		'a further subdomain that ends in a dot': [app({ subdomain: ['a', 'b.'] }), /apps\.api\.subdomain\[1\]: does not match/],
		'a port that is taken': [app({ ports: [4030] }), /apps\.api: its container needs port 4030 twice/],
		'a service named like an app': [{ services: { ...SERVICES, web: { ports: [1] } } }, /services\.web: an app has this name too/],
		'services without an infrastructure file': [{ infrastructure: undefined }, /services\.idp: there is no "infrastructure" file/],
		'a template that is none': [{ envTemplates: ['infra.yml'] }, /envTemplates\[0\]: does not match/],
		'a template that does not exist': [{ envTemplates: ['apps/api/.env.example'] }, /do not exist: apps\/api\/\.env\.example/],
	};
	Object.entries(refusals).forEach(([name, [config, message]]) => test(`refuses ${name}`, () => assert.throws(() => read(config), message)));
});

describe('addresses', () => {
	const urls = (context) => Object.fromEntries(placeholdersOf(context.config, context.identity));
	test('behind the tunnel; what has no subdomain stays on localhost', () => assert.deepEqual(urls(read()), {
		DEV_WEB_URL: 'https://pc.alice.dev.example.com', DEV_WEB_HOST: 'pc.alice.dev.example.com',
		DEV_API_URL: 'https://api.pc.alice.dev.example.com', DEV_API_HOST: 'api.pc.alice.dev.example.com',
		DEV_NPM_URL: 'https://npm.pc.alice.dev.example.com', DEV_NPM_HOST: 'npm.pc.alice.dev.example.com',
		DEV_IDP_URL: 'https://idp.pc.alice.dev.example.com', DEV_IDP_HOST: 'idp.pc.alice.dev.example.com',
		DEV_POSTGRES_URL: 'http://localhost:4030', DEV_POSTGRES_HOST: 'localhost:4030',
	}));
	test('a subdomain with dots', () => {
		const context = read({ apps: { ...APPS, api: { ...APPS.api, subdomain: ['calendar.shop', 'events.api'] } } });
		const { DEV_API_URL, DEV_EVENTS_API_HOST } = urls(context);
		assert.deepEqual([DEV_API_URL, DEV_EVENTS_API_HOST], ['https://calendar.shop.pc.alice.dev.example.com', 'events.api.pc.alice.dev.example.com']);
		assert.match(frpcConfig(context.config, context.identity), /name = "shop-events-api-pc"[^[]*customDomains = \["events\.api\.pc\.alice\.dev\.example\.com"\]/);
	});
	test('on localhost, at the ports of the host, without a dev.env', () => {
		const { DEV_API_URL, DEV_NPM_URL, DEV_IDP_HOST } = urls(read({ tunnel: { ...TUNNEL, identity: 'none.env' } }));
		assert.deepEqual([DEV_API_URL, DEV_NPM_URL, DEV_IDP_HOST], ['http://localhost:4010', 'http://localhost:4010', 'localhost:4013']);
	});
	test('a dev.env that is not filled in is refused, without its token', () => {
		assert.throws(() => read({ files: { '.workspace/dev.env': 'FRP_GATE_USER=Alice\n' } }), /FRP_GATE_USER must be.*DEV_DEVICE must be.*FRP_GATE_TOKEN is empty/s);
		assert.throws(() => read({ files: { '.workspace/dev.env': `${DEV_ENV}DEV_DEVICE=\n` } }), (error) => !error.message.includes('must-not-leak'));
	});
});

describe('infrastructure', () => {
	const context = read();
	const { services, networks, configs } = infrastructureDefinition(context.config, COMPOSED, context.identity);

	test('a service joins the apps that use it, on the container that has its network', () => {
		assert.deepEqual(services.idp, { ports: ['127.0.0.1:4013:8080'], networks: { back: { aliases: ['idp'] }, 'app-api': { aliases: ['idp'] } } });
		assert.deepEqual(services['postgres-net'], { ports: ['127.0.0.1:4030:5432'], networks: { default: { aliases: ['postgres'] }, 'app-api': { aliases: ['postgres'] } } });
		assert.equal(services.postgres, undefined);
		assert.deepEqual(networks['app-api'], { external: true, name: 'shop-app-api' });
	});
	test('the tunnel reaches what has a subdomain and nothing else', () => {
		assert.deepEqual(Object.keys(services.frpc.networks), ['app-web', 'app-api', 'back']);
		assert.deepEqual([...configs.frpc.content.matchAll(/^(?:name|localAddr|customDomains) = (.*)$/gm)].map(([, value]) => value), [
			'"shop-web-pc"', '["pc.alice.dev.example.com"]', '"web:4000"', '"shop-api-pc"', '["api.pc.alice.dev.example.com"]', '"api:3000"',
			'"shop-npm-pc"', '["npm.pc.alice.dev.example.com"]', '"api:3000"', '"shop-idp-pc"', '["idp.pc.alice.dev.example.com"]', '"idp:8080"',
		]);
	});
	test('the token stays in dev.env', () => assert.ok(!JSON.stringify([services, configs, context.identity]).includes('must-not-leak')));
	test('no tunnel without a dev.env', () => assert.equal(infrastructureDefinition(context.config, COMPOSED, undefined).services.frpc, undefined));
	test('the server and its port', () => assert.match(frpcConfig(context.config, context.identity), /^serverAddr = "gate\.example\.com"\nserverPort = 7000\n/));
	test('a service the file does not have, or that has no network, is named', () => {
		assert.throws(() => infrastructureDefinition(context.config, { services: {} }, undefined), /services\.idp: the infrastructure file has no service "idp"/);
		assert.throws(() => infrastructureDefinition(context.config, { services: { idp: { network_mode: 'host' } } }, undefined), /"idp" is on no network/);
	});
	test('an app finds them on its own localhost, at the ports of the host', () => {
		const forwards = (name) => JSON.parse(composeDefinition(context, context.config.apps[name], 'serve', 'deps').services[`${name}-app`].environment.FORWARD_PORTS);
		assert.deepEqual(forwards('api'), [{ port: 4013, host: 'idp', to: 8080 }, { port: 4030, host: 'postgres', to: 5432 }]);
		assert.deepEqual(forwards('web'), []);
	});
});
