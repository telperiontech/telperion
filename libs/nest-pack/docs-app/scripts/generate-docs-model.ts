/**
 * Generates `docs-model.json` for the osw/nest-pack docs remote from the nest-pack sources.
 *
 * Usage: node -r @swc-node/register libs/nest-pack/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/nest-pack',
	packageName: '@telperion/nest-pack',
	tagPrefix: 'nest-pack-v',
	basePath: BASE_PATH,
	out: 'libs/nest-pack/docs-app/src/generated/docs-model.json',
	// One category per entry point, in sidebar order
	categories: {
		auth: { title: 'Auth', description: 'A global JWT guard with public routes, a fixed bearer token guard, and tokens bound to a claim of the request.' },
		'sign-in': { title: 'Sign-in', description: 'Signing people in at an OpenID provider with full-page redirects, from the login route to the callback.' },
		'refresh-tokens': { title: 'Refresh tokens', description: 'The rule of refresh tokens that work once: a lost answer is forgiven, a stolen token ends the session.' },
		access: { title: 'Access', description: 'Guards for routes about one entity: resolve the caller\'s access from a route parameter, then check the route\'s requirements.' },
		host: { title: 'Host', description: 'A middleware that resolves each request\'s host to an entity, such as the tenant of a subdomain.' },
		'signing-keys': { title: 'Signing keys', description: 'RS256 signing keys in the database, encrypted at rest, published as a JWKS and rotated without downtime.' },
		relay: { title: 'Relay', description: 'An outbox relay run by the service: a table handed to consumers in order, each inside the transaction that moves its cursor.' },
		bootstrap: { title: 'Bootstrap', description: 'Creating and starting a service\'s HTTP app with helmet, cookies, CORS, validation, /health and the API document.' },
		health: { title: 'Health', description: 'A /health answer from named checks of what the service depends on, required or optional.' },
		spa: { title: 'SPA', description: 'Serving a single-page app\'s build from the service\'s origin: pages with strict headers, hashed assets cached for good, a 404 page for browsers.' },
		fetch: { title: 'Fetch', description: 'Nest on fetch runtimes (Service Workers, Cloudflare Workers, Deno, Bun): an HTTP adapter that answers web Requests with web Responses.' },
		cli: { title: 'CLI', description: 'Commands of a service\'s own CLI, run against its module without HTTP.' },
		validation: { title: 'Validation', description: 'Decorators for DTOs: strings trimmed before they are validated, and fields that may be null but not missing.' },
		pagination: { title: 'Pagination', description: 'The query DTO and the response of a paged list endpoint, for the ng-pack pagination client.' },
	},
	// Modules whose file name does not name the declaration they are about
	primaries: {
		'signing-keys/signing-key.entity': 'SigningKeyRecord',
		'signing-keys/signing-keys.command': 'SigningKeysCommand',
		'signing-keys/signing-keys.module': 'SigningKeysModule',
		'relay/pg-relay.module': 'PgRelayModule',
		'signing-keys/signing-key-schedule': 'SigningKeySchedule',
	},
	// Internal: the verifier lookup shared by the auth guards, and the cookie of OidcSignIn
	exclude: ['auth/verifier-source', 'sign-in/sign-in-cookie'],
});
