import { useEffect, useMemo } from 'react';
import { navigate } from '@osw/core';
import { NotFound, usePageMeta } from '@osw/docs';
import { usePathname } from '@osw/react';
import { ApiDocsContext, type ApiDocs } from './config';
import { ApiLayout } from './layout';
import { CategoryPage, EntryPage } from './pages';
import { pageMeta, resolveRoute, type ApiRoute, type PageMeta } from './routing';

function metaOf(route: ApiRoute, name: string): PageMeta {
	switch (route.type) {
		case 'entry':
			return pageMeta.entry(name, route.entry);
		case 'category':
			return pageMeta.category(name, route.category);
		case 'guide':
			return pageMeta.guide(name, route.guide);
		default:
			return pageMeta.overview(name);
	}
}

function activeId(route: ApiRoute): string | undefined {
	if (route.type === 'entry') return route.entry.id;

	if (route.type === 'category') return route.category.id;

	if (route.type === 'guide') return `guides/${route.guide.id}`;

	return undefined;
}

function Page({ route, docs }: { route: ApiRoute; docs: ApiDocs }) {
	switch (route.type) {
		case 'overview':
			return <docs.overview />;
		case 'guide':
			return <route.guide.page />;
		case 'category':
			return <CategoryPage category={route.category} />;
		case 'entry':
			return <EntryPage entry={route.entry} />;
		default:
			return <NotFound title="No such module" backHref={docs.overviewPath()} backLabel="Browse all modules" />;
	}
}

/**
 * Root component of an API reference remote: routes the overview, guide, category and entry
 * pages under `docs.basePath` and frames them with the sidebar.
 */
export function ApiDocsRoot({ docs }: { docs: ApiDocs }) {
	const pathname = usePathname();
	const route = useMemo(() => resolveRoute(pathname, docs), [pathname, docs]);

	useEffect(() => {
		if (route.type === 'redirect') navigate(route.to, { replace: true });
	}, [route]);

	const meta = metaOf(route, docs.name);

	usePageMeta(meta.title, route, meta.description);

	if (route.type === 'redirect') return null;

	return (
		<ApiDocsContext.Provider value={docs}>
			<ApiLayout activeId={activeId(route)}>
				<Page route={route} docs={docs} />
			</ApiLayout>
		</ApiDocsContext.Provider>
	);
}
