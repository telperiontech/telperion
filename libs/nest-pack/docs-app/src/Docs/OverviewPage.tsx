import { CodeBlock, CodeLine } from '@osw/docs';
import { EntryList, useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

const usage = `import { createAccessGuard } from '@telperion/nest-pack/access';
import { createJwtAuthGuard } from '@telperion/nest-pack/auth';
import { Page, PageQuery } from '@telperion/nest-pack/pagination';

// Every route needs a valid JWT, unless it is marked public
export const AuthGuard = createJwtAuthGuard<TokenPayload>();

// Routes about one project: 404 for unknown ids, 403 for missing permissions
export const ProjectAccessGuard = createAccessGuard({
  param: 'projectId',
  inject: [ProjectAccessService],
  resolve: (projectId, request: AuthenticatedRequest, access) => access.of(request.user, projectId),
  allows: (access, permission: ProjectPermission) => access.permissions.has(permission),
});

@Controller('projects/:projectId/items')
@ProjectAccessGuard.require('project.view')
export class ItemsController {
  @Get()
  async list(@Query() query: PageQuery, @ProjectAccessGuard.access() access: ProjectAccess): Promise<Page<Item>> {
    const [items, total] = await this.items.findAndCount({ where: { project: access.project }, ...PageQuery.skipTake(query) });

    return Page.of(items, total, query);
  }
}`;
/** The entry points that need more than Nest itself, and what they need */
const REQUIREMENTS = [
	{ entry: 'auth', needs: '@nestjs/jwt, unless the guards get a verifier of your own' },
	{ entry: 'sign-in', needs: 'express and cookie-parser (with @nestjs/platform-express), and jose for the relying party' },
	{ entry: 'bootstrap', needs: '@nestjs/platform-express, @nestjs/swagger, helmet and cookie-parser' },
	{ entry: 'health', needs: 'rxjs and express (with @nestjs/platform-express)' },
	{ entry: 'spa', needs: 'express (with @nestjs/platform-express)' },
	{ entry: 'npm-registry', needs: 'express (with @nestjs/platform-express)' },
	{ entry: 'maven-registry', needs: 'express (with @nestjs/platform-express)' },
	{ entry: 'swift-registry', needs: 'express (with @nestjs/platform-express)' },
	{ entry: 'docker-registry', needs: 'express (with @nestjs/platform-express)' },
	{ entry: 'signing-keys', needs: '@nestjs/typeorm, typeorm, jose, rxjs and pg' },
	{ entry: 'relay', needs: '@nestjs/typeorm, typeorm and rxjs' },
	{ entry: 'license', needs: 'rxjs' },
	{ entry: 'validation', needs: 'class-transformer, usually with class-validator' },
	{ entry: 'pagination', needs: 'class-transformer and class-validator' },
];

export function OverviewPage() {
	const { model, docsPath, guidePath, entriesOf } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">NestJS guards and building blocks, declared once</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					Auth and access guards made from a few options, OpenID sign-in, host resolution for multi-tenant apps, rotating signing keys,
					service bootstrap, health checks and CLI commands, single-page apps served from the service, and the DTOs of validation and pagination. The NestJS counterpart of{' '}
					<a href="/ng-pack" className="font-medium text-secondary-660 hover:underline">@telperion/ng-pack</a>.
				</p>
				<CodeLine code={`pnpm add ${model.packageName}`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
				<p className="mt-3 max-w-2xl text-sm text-neutral-550">
					Peer dependencies: <span className="font-mono">@nestjs/common</span> and <span className="font-mono">@nestjs/core</span> 11 or 12.
					The others are optional, each needed only by the entry points below.
				</p>
			</header>

			<section aria-labelledby="usage" className="mt-12">
				<h2 id="usage" className="text-lg font-semibold tracking-tight">Guards from options</h2>
				<p className="mt-1 text-sm text-neutral-660">
					Each factory returns a guard class with its own decorators: no metadata keys, no hand-written 401, 403 and 404 answers.
				</p>
				<CodeBlock code={usage} copyable={false} className="mt-4" />
			</section>

			<section aria-labelledby="requirements" className="mt-12">
				<h2 id="requirements" className="text-lg font-semibold tracking-tight">Optional peer dependencies</h2>
				<p className="mt-1 text-sm text-neutral-660">
					The root entry point holds only <span className="font-mono">access</span> and <span className="font-mono">host</span>, so a
					project installs only what the entry points it imports need.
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
					<p className="mt-1 text-sm text-neutral-660">
						{category.description} <span className="font-mono text-xs text-neutral-550">{`${model.packageName}/${category.id}`}</span>
					</p>
					<div className="mt-4">
						<EntryList entries={entriesOf(category)} />
					</div>
				</section>
			))}
		</div>
	);
}
