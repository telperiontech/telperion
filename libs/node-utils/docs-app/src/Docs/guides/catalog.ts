/** The guides, in sidebar order. React-free: the sitemap reads it */
export const GUIDE_CATALOG = [
	{ id: 'environment', title: 'Environment', summary: 'Validate the environment at startup into a typed config: required variables, weak secrets, typed fields and every problem in one error.' },
	{ id: 'passwords', title: 'Password hashing', summary: 'Argon2id as PHC strings, scrypt, verifying bcrypt and legacy hashes, and rehashing them on the next sign-in.' },
	{ id: 'encryption', title: 'Encryption and tokens', summary: 'AES-256-GCM at rest, keys per purpose, sealed values for cookies, hashed and random tokens, PKCE and constant-time comparison.' },
	{ id: 'webhooks', title: 'Webhooks', summary: 'Standard Webhooks: sign deliveries, verify them in constant time against replays, and rotate secrets without downtime.' },
	{ id: 'license-keys', title: 'License keys', summary: 'Offline license keys signed with Ed25519, verified with public keys only, and a status that follows expiry and new keys, and a CLI that signs them.' },
	{ id: 'postgres', title: 'Postgres', summary: 'LISTEN/NOTIFY as observables, live queries, advisory locks, domain errors, predicates, SQL fragments, and an outbox relay that never misses a late commit.' },
	{ id: 'redis', title: 'Redis', summary: 'Pub/sub as observables, leases shared by many servers with one sweeper per entry, and Lua scripts with EVALSHA.' },
	{ id: 'network', title: 'Fetching user URLs (SSRF)', summary: 'Requests that reach only public addresses, checked per connection, and allowlists of hosts.' },
	{ id: 'oidc', title: 'OpenID Connect', summary: 'Sign people in with any standard identity provider: PKCE, verified ID tokens, refresh, revocation and logout, and ID tokens a native app sends.' },
	{ id: 'sitemaps', title: 'Sitemaps', summary: 'sitemap.xml and robots.txt for a prerendered app, from the command line or code.' },
	{ id: 'markdown', title: 'Markdown', summary: 'Markdown files rendered at build time into a TypeScript module a prerendered site imports, with editor notes dropped and drafts marked.' },
	{ id: 'mail', title: 'Mail', summary: 'Send mail over SMTP: settings from the environment, TLS and short timeouts by default, and one call for apps that may run without a mail server.' },
	{ id: 'metrics', title: 'Metrics', summary: 'A Prometheus /metrics endpoint without a client library, and the event loop delay per window.' },
	{ id: 'processes', title: 'Processes and terminal', summary: 'Child processes as Observables of their output lines, with exit codes, abort and the whole process tree ended on unsubscribe, a promise form, Ctrl+C as an Observable, file watching, and status markers that fall back to ASCII.' },
	{ id: 'testing', title: 'Testing', summary: 'A headless Chrome that records what goes wrong in a page, HTTP sessions, event streams, a webhook receiver, a Postgres database, a guard against overlapping queries and a static site server for e2e tests, the addresses and containers of a dev-containers environment, a mail transport in memory, and TypeORM repositories without a database.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];
