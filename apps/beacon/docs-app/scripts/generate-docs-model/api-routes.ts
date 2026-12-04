import type { ApiGroup, ApiRoute } from '../../src/model/types';
import { docMarkdown, funcBody, funcDoc, type GoPackage } from '../../../../../apps/osw/kit/build/src/docs-model/go-source';

/** `Read Scope = "read"` in `internal/access` → `Read` → `read` */
export function scopeNames(access: GoPackage): Map<string, string> {
	return new Map([...access.source.matchAll(/^\s*(\w+)\s+Scope = "(\w+)"/gm)].map(([, name, value]) => [name, value]));
}

interface Guard {
	scope: string;
	cost: number;
}

/** `s.route(access.Start, startCost, …)`'s arguments: the scope's value and the cost, a number or a constant of the package */
function guardOf(api: GoPackage, scopes: Map<string, string>, scope: string, cost: string, problems: string[]): Guard {
	const scopeName = /^access\.(\w+)$/.exec(scope)?.[1];
	const value = scopeName ? scopes.get(scopeName) : scope === '""' ? '' : undefined;
	const costValue = /^[\d.]+$/.test(cost) ? Number(cost) : Number(new RegExp(`\\b${cost}\\s*=\\s*([\\d.]+)`).exec(api.source)?.[1]);

	if (value === undefined) problems.push(`internal/api: unknown scope ${scope}`);

	if (Number.isNaN(costValue)) problems.push(`internal/api: unknown cost ${cost}`);

	return { scope: value ?? '', cost: costValue };
}

/** The handler's body plus the bodies of the helpers it calls with the request: `s.helper(r)` and `helper(r)` */
function withHelpers(api: GoPackage, body: string): string {
	const helpers = [...body.matchAll(/(?:\bs\.|(?<![.\w]))(\w+)\(r\)/g)].map(([, name]) => funcBody(api, name) ?? '');

	return [body, ...helpers].join('\n');
}

/**
 * The automation API reference, from `AutomationRoutes` in `internal/api`: one entry per
 * `mux.Handle("METHOD /api/v1/path", guard(s.handler))`, where a guard is `s.route(scope, cost, …)`
 * or one of the function's shorthands for it (`read := func(h) { return s.route(access.Read, 1, h) }`).
 * Described by the handler's doc comment.
 */
export function apiGroups(api: GoPackage, access: GoPackage, problems: string[]): ApiGroup[] {
	const routes = funcBody(api, 'AutomationRoutes') ?? '';
	const scopes = scopeNames(access);

	if (!routes) problems.push('internal/api: AutomationRoutes not found');

	const shorthands = new Map(
		[...routes.matchAll(/(\w+) := func\(h http\.HandlerFunc\) http\.Handler \{ return s\.route\(([\w.]+|""), ([\w.]+),/g)].map(([, name, scope, cost]) => [
			name,
			guardOf(api, scopes, scope, cost, problems),
		]),
	);
	const groups = new Map<string, ApiRoute[]>();
	const handled = /mux\.Handle\("(GET|POST|PUT|DELETE) \/api\/v1\/([^"]*)", (?:(\w+)\(s\.(\w+)\)|s\.route\(([\w.]+|""), ([\w.]+), s\.(\w+)\))\)/g;

	for (const [, method, path, shorthand, shorthandHandler, scope, cost, routeHandler] of routes.matchAll(handled)) {
		const handler = shorthandHandler ?? routeHandler;
		const guard = shorthand ? shorthands.get(shorthand) : guardOf(api, scopes, scope, cost, problems);
		const doc = funcDoc(api, handler);
		const body = withHelpers(api, funcBody(api, handler) ?? '');

		if (!guard) problems.push(`internal/api: ${shorthand} is not a route guard`);

		if (!doc?.length) problems.push(`internal/api: ${handler} (${method} ${path}) has no doc comment`);

		const route: ApiRoute = {
			method: method as ApiRoute['method'],
			path,
			scope: guard?.scope ?? '',
			cost: guard?.cost ?? 1,
			description: docMarkdown(doc ?? [], { name: handler }),
			query: [...new Set([...body.matchAll(/URL\.Query\(\)\.Get\("(\w+)"\)/g)].map(([, name]) => name))],
			headers: [...new Set([...body.matchAll(/r\.Header\.Get\("([\w-]+)"\)/g)].map(([, name]) => name))],
		};
		const resource = path.split('/')[0];

		groups.set(resource, [...(groups.get(resource) ?? []), route]);
	}

	return [...groups].map(([resource, groupRoutes]) => ({ resource, routes: groupRoutes }));
}
