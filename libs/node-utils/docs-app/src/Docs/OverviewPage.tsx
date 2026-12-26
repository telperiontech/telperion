import { CodeBlock, CodeLine } from '@osw/docs';
import { EntryList, useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

const usage = `import { defineEnv, EnvField } from '@telperion/node-utils/env';
import { AesGcmCipher, deriveKey, PhcPasswordHasher } from '@telperion/node-utils/crypto';
import { PgNotifications } from '@telperion/node-utils/pg';

// Fails at startup with every problem at once; returns the typed env
const env = defineEnv({
  required: ['APP_SECRET', 'DATABASE_URL'],
  fields: { PORT: EnvField.number(3000), CORS_ORIGIN: EnvField.list() },
})(process.env);

// Argon2id hashes; scrypt and bcrypt hashes verify and are rehashed on the next sign-in
const passwords = new PhcPasswordHasher();

// Refresh tokens encrypted at rest, with a key of their own
const tokens = new AesGcmCipher(deriveKey(env.APP_SECRET, 'refresh-token'));

// Settings every instance keeps live, read again on each NOTIFY
const notifications = new PgNotifications(PgNotifications.connector(env.DATABASE_URL));
const settings$ = notifications.liveQuery('settings', () => settings.findOneBy({ id: 1 }));`;
/** The entry points that need an optional peer dependency, and which */
const REQUIREMENTS = [
	{ entry: 'crypto', needs: '@node-rs/argon2 for Argon2 and bcryptjs for bcrypt in PhcPasswordHasher, loaded on first use' },
	{ entry: 'pg', needs: 'pg and rxjs' },
	{ entry: 'redis', needs: 'ioredis, and rxjs for RedisPubSub (import redis/redis-lease-hash to leave rxjs out)' },
	{ entry: 'net', needs: 'undici for publicOnlyConnector' },
	{ entry: 'oidc', needs: 'jose and rxjs' },
	{ entry: 'license', needs: 'rxjs' },
	{ entry: 'event-loop', needs: 'rxjs' },
	{ entry: 'testing/http', needs: 'rxjs and @telperion/sse for EventStream' },
	{ entry: 'testing/webhooks', needs: 'rxjs' },
	{ entry: 'testing/pg', needs: '@electric-sql/pglite and @electric-sql/pglite-socket, or pg for an external server, loaded on first use' },
	{ entry: 'testing/typeorm', needs: 'typeorm' },
];

export function OverviewPage() {
	const { model, docsPath, guidePath, entriesOf } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">The parts every Node.js service writes again</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					A validated environment, password hashing and encryption, Postgres and Redis as observables, requests that reach only
					public addresses, an OpenID Connect relying party, license keys, metrics, sitemaps and the doubles of tests. Framework-free;
					its NestJS counterpart is <a href="/nest-pack" className="font-medium text-secondary-660 hover:underline">@telperion/nest-pack</a>.
				</p>
				<CodeLine code={`pnpm add ${model.packageName}`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
				<p className="mt-3 max-w-2xl text-sm text-neutral-550">
					The root entry point holds only <span className="font-mono">crypto</span>, <span className="font-mono">env</span>,{' '}
					<span className="font-mono">webhooks</span>, <span className="font-mono">ensureDirectory</span> and{' '}
					<span className="font-mono">writeFileAtomic</span>; import the others by their own path.
				</p>
			</header>

			<section aria-labelledby="usage" className="mt-12">
				<h2 id="usage" className="text-lg font-semibold tracking-tight">A service's foundations</h2>
				<p className="mt-1 text-sm text-neutral-660">Each entry point is a class or function with options, not a framework to adopt.</p>
				<CodeBlock code={usage} copyable={false} className="mt-4" />
			</section>

			<section aria-labelledby="requirements" className="mt-12">
				<h2 id="requirements" className="text-lg font-semibold tracking-tight">Optional peer dependencies</h2>
				<p className="mt-1 text-sm text-neutral-660">
					Every peer dependency is optional, needed only by the entry points below, so a project installs only what it imports.
				</p>
				<ul className="mt-4 divide-y divide-neutral-40 rounded-xl border border-neutral-40">
					{REQUIREMENTS.map(({ entry, needs }) => (
						<li key={entry} className="grid gap-1 p-3 text-sm sm:grid-cols-[16rem_minmax(0,1fr)] sm:gap-4">
							<a href={docsPath(entry)} className="font-mono text-secondary-660 hover:underline">{`${model.packageName}/${entry}`}</a>
							<span className="text-neutral-660">{needs}</span>
						</li>
					))}
				</ul>
			</section>

			<section aria-labelledby="guides" className="mt-12">
				<h2 id="guides" className="text-lg font-semibold tracking-tight">Guides</h2>
				<ul className="mt-4 grid gap-3 sm:grid-cols-2">
					{GUIDE_CATALOG.map((guide) => (
						<li key={guide.id}>
							<a href={guidePath(guide.id)} className="block h-full rounded-xl border border-neutral-40 p-4 transition-colors hover:border-secondary-240">
								<span className="text-sm font-semibold text-neutral-900">{guide.title}</span>
								<span className="mt-1 block text-sm text-neutral-660">{guide.summary}</span>
							</a>
						</li>
					))}
				</ul>
			</section>

			{model.categories.map((category) => (
				<section key={category.id} aria-labelledby={`category-${category.id}`} className="mt-12">
					<h2 id={`category-${category.id}`} className="text-lg font-semibold tracking-tight">
						<a href={docsPath(category.id)} className="hover:text-secondary-660">{category.title}</a>
					</h2>
					<p className="mt-1 text-sm text-neutral-660">{category.description}</p>
					<div className="mt-4">
						<EntryList entries={entriesOf(category)} />
					</div>
				</section>
			))}
		</div>
	);
}
