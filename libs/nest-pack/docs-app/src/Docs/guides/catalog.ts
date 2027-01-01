/** The guides, in sidebar order. React-free: the sitemap reads it */
export const GUIDE_CATALOG = [
	{ id: 'jwt-auth', title: 'JWT auth', summary: 'A global guard that requires a valid JWT, public routes, verifiers of your own and optional users on public routes.' },
	{ id: 'bearer-token', title: 'Bearer token routes', summary: 'One fixed token for a metrics endpoint or a webhook, compared in constant time, and 404 while it is unset.' },
	{ id: 'sign-in', title: 'Recent sign-in guards', summary: 'Routes for allowed users with a recent sign-in, e.g. an admin panel: max age, allow-list and a header against CSRF.' },
	{ id: 'api-keys', title: 'API keys', summary: 'Many keys for machine clients, stored only as hashes, found in the database, with the owner on the handler and a last-use touch.' },
	{ id: 'oidc-sign-in', title: 'OpenID sign-in', summary: 'Signing people in at an OpenID provider with full-page redirects: a sealed cookie, the state check, a code for the web app that only its browser can redeem, sign-out, and a reason for every failure.' },
	{ id: 'claim-binding', title: 'Claim-bound tokens', summary: 'Tokens that pass only where they were issued: a claim of the token equal to a value of the request.' },
	{ id: 'access', title: 'Access guards', summary: 'Routes about one entity: the caller\'s access from a route parameter, body or query, then 404 or 403.' },
	{ id: 'host', title: 'Host resolution', summary: 'The tenant of a subdomain, resolved before guards and routes run, with 404 for unknown hosts.' },
	{ id: 'signing-keys', title: 'Rotating signing keys', summary: 'RS256 keys in the database, encrypted at rest, published as a JWKS ahead of use and rotated without downtime.' },
	{ id: 'relay', title: 'Outbox relay', summary: 'An outbox table handed to consumers in order, exactly once each, from bootstrap to shutdown and on every instance.' },
	{ id: 'webhooks', title: 'Webhook routes', summary: 'The raw body and the parsed JSON of a webhook together, with a size limit, to check a signature over the exact bytes.' },
	{ id: 'service-bootstrap', title: 'Service bootstrap', summary: 'One call in main.ts: helmet, signed cookies, CORS, validation, /health, the API document and the port.' },
	{ id: 'health', title: 'Health checks', summary: '/health from named checks of the databases, Redis and storage a service depends on: ok, degraded or error, with the failing ones named.' },
	{ id: 'spa', title: 'Single-page apps', summary: 'A UI\'s build served from the service\'s origin: pages without cache and with a strict CSP, hashed assets cached for good, a 404 page for browsers.' },
	{ id: 'npm-registry', title: 'Private npm registry', summary: 'A product\'s private packages served from its own host, read with customers\' tokens and published once per version.' },
	{ id: 'maven-registry', title: 'Private Maven repository', summary: 'A product\'s private AARs and JARs for Gradle and Maven: customers\' tokens, versions visible only when complete, and never changed.' },
	{ id: 'swift-registry', title: 'Private Swift package registry', summary: 'A product\'s private Swift packages for SwiftPM and Xcode, XCFrameworks included: customers\' tokens, checked archives, and versions that never change.' },
	{ id: 'docker-registry', title: 'Private container images', summary: 'A read-only gate in front of private images: docker login with a customer\'s token, released versions only, layers straight from the source.' },
	{ id: 'service-cli', title: 'Service CLI', summary: 'Commands that run against the service\'s module without HTTP, e.g. inside its container.' },
	{ id: 'vite', title: 'Building with Vite', summary: 'A service as ES modules for Node, with workspace libraries built in, and a restart after each build while watching.' },
	{ id: 'license-gate', title: 'License gate', summary: 'A service that starts only under a valid offline license, and closes when the license runs out.' },
	{ id: 'dtos', title: 'Validation and pagination', summary: 'Trimmed strings before validation, and the query and response of a paged list endpoint.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];
