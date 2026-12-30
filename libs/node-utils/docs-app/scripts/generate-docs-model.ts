/**
 * Generates `docs-model.json` for the osw/node-utils docs remote from the node-utils sources.
 *
 * Usage: node -r @swc-node/register libs/node-utils/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/node-utils',
	packageName: '@telperion/node-utils',
	tagPrefix: 'node-utils-v',
	basePath: BASE_PATH,
	out: 'libs/node-utils/docs-app/src/generated/docs-model.json',
	// The root-level modules, `ensure-directory` and `write-file-atomic`
	rootCategory: 'fs',
	// One category per entry point, in sidebar order
	categories: {
		env: { title: 'Environment', description: 'Environment variables validated once at startup into a typed config, with every problem reported together.' },
		crypto: { title: 'Crypto', description: 'Password hashing, authenticated encryption, sealed values, derived keys, tokens and constant-time comparison.' },
		pg: { title: 'Postgres', description: 'LISTEN/NOTIFY as observables, live queries, advisory locks, error codes, SQL fragments with their parameters, and an outbox relay with its watermark.' },
		mail: { title: 'Mail', description: 'Mail over SMTP with nodemailer: settings from the environment, short timeouts, and one call for apps that may run without a mail server.' },
		redis: { title: 'Redis', description: 'Pub/sub as observables, leases shared by many servers, and Lua scripts that survive a restart.' },
		net: { title: 'Network', description: 'Outgoing requests to public addresses only, for URLs your users give you (SSRF), and host allowlists.' },
		oidc: { title: 'OpenID Connect', description: 'A relying party: authorization URLs with PKCE, the code exchange and the ID token verified against the issuer\'s keys.' },
		license: { title: 'License keys', description: 'Offline license keys signed with Ed25519, and a watch that tells the app when one expires.' },
		sitemap: { title: 'Sitemap', description: 'sitemap.xml and robots.txt for prerendered sites, written at build time.' },
		promtext: { title: 'Prometheus text', description: 'Metrics in the Prometheus exposition format, without a metrics registry.' },
		'event-loop': { title: 'Event loop', description: 'Event loop delay as an observable, for health checks and metrics.' },
		'child-process': { title: 'Child processes', description: 'Commands run as observables of their output lines, ending with their exit code, an abort or an unsubscribe; and as a promise of their output.' },
		terminal: { title: 'Terminal', description: 'Status markers for console output that fall back to ASCII where the terminal cannot render Unicode.' },
		stdio: { title: 'Standard output', description: 'Output written completely before the process exits.' },
		'dev-containers': { title: 'Dev containers', description: 'The addresses and containers of a checkout that runs in dev-containers, and commands in them, for e2e tests and scripts.' },
		'testing/http': { title: 'Testing: HTTP', description: 'An HTTP session with a cookie jar for e2e tests, and Server-Sent Events read as an observable.' },
		'testing/webhooks': { title: 'Testing: webhooks', description: 'A webhook endpoint on this machine that keeps what it receives, answers the statuses a test queues and verifies signatures.' },
		'testing/oidc': { title: 'Testing: OpenID Connect', description: 'An OpenID Connect provider on this machine that signs in test accounts, with or without a browser.' },
		'testing/browser': { title: 'Testing: browser', description: 'A headless Chrome that records what goes wrong in a page, knows when it has settled, and saves a screenshot of a failed test.' },
		'testing/pg': { title: 'Testing: Postgres', description: 'An empty Postgres database for a spec, in WebAssembly or on a real server, a free port, and a guard against queries sent side by side.' },
		'testing/mail': { title: 'Testing: mail', description: 'A nodemailer transport that keeps sent mails in memory for tests.' },
		'testing/typeorm': { title: 'Testing: TypeORM', description: 'In-memory TypeORM repositories and data source with transactions, for unit tests without a database.' },
		fs: { title: 'File system', description: 'A directory that exists, created with its parents when missing (also as the `nu ensure-dir` command), and files written at once, so readers never see a part of them.' },
	},
	// Internal helpers: neither a barrel nor the package's exports reach them
	exclude: [
		'env/env-problems',
		'env/parse-env-fields',
		'net/bare-host',
		'testing/browser/page-requests',
		'testing/oidc/sign-in-page',
		'testing/typeorm/column-values',
		'testing/typeorm/find-order',
		'testing/typeorm/insert-conflict',
		'testing/typeorm/where-matcher',
	],
});
