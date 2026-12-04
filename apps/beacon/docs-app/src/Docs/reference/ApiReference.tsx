import type { ReactNode } from 'react';
import { Markdown } from '@osw/docs';
import { Code } from '@osw/react';
import { routeId } from '../../model/ids';
import type { ApiRoute } from '../../model/types';
import { model } from '../model';
import { Pill } from './Pill';

function Detail({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
			<dt className="w-16 shrink-0 text-xs font-semibold tracking-wide text-neutral-550 uppercase">{label}</dt>
			<dd className="flex min-w-0 flex-wrap gap-1.5">{children}</dd>
		</div>
	);
}

function RouteCard({ route }: { route: ApiRoute }) {
	return (
		<article id={routeId(route.method, route.path)} className="scroll-mt-20 rounded-xl border border-neutral-40 p-4">
			<h3 className="flex flex-wrap items-center gap-2 font-mono text-sm">
				<Pill tone={route.method === 'GET' ? 'secondary' : 'primary'} mono>{route.method}</Pill>
				<span className="break-all text-neutral-900">/api/v1/{route.path}</span>
			</h3>
			<Markdown source={route.description} />
			<dl className="mt-3 space-y-1.5 text-sm">
				<Detail label="Scope">
					{route.scope ? <Code code={route.scope} /> : <span className="text-neutral-550">any token</span>}
					{route.cost !== 1 && <span className="text-neutral-550">counts {route.cost} against the rate limit</span>}
				</Detail>
				{route.query.length > 0 && <Detail label="Query">{route.query.map((name) => <Code key={name} code={`?${name}=`} />)}</Detail>}
				{route.headers.length > 0 && <Detail label="Header">{route.headers.map((name) => <Code key={name} code={name} />)}</Detail>}
			</dl>
		</article>
	);
}

/** The automation API, grouped by resource: routes and scopes from `AutomationRoutes`, described by their handlers */
export function ApiReference() {
	return (
		<>
			{model.api.map((group) => (
				<section key={group.resource} aria-labelledby={`api-${group.resource}`} className="mt-10">
					<h2 id={`api-${group.resource}`} className="scroll-mt-20 text-lg font-semibold tracking-tight capitalize">{group.resource}</h2>
					<div className="mt-4 space-y-3">
						{group.routes.map((route) => <RouteCard key={`${route.method} ${route.path}`} route={route} />)}
					</div>
				</section>
			))}
		</>
	);
}
