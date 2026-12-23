import { useMemo } from 'react';
import { ImageSources, NotFound, overviewTitle, pageTitle, usePageMeta } from '@osw/docs';
import { usePathname } from '@osw/react';
import { DocsLayout } from './layout';
import { imageUrl, model } from './model';
import { DocPage, OverviewPage } from './pages';
import { homePath, resolveRoute, type Route } from './routing';

function titleOf(route: Route): string {
	if (route.type === 'page') return pageTitle(route.page.title, model.name);

	return overviewTitle(model.name);
}

function activeSlug(route: Route): string | undefined {
	if (route.type === 'home') return '';

	return route.type === 'page' ? route.page.slug : undefined;
}

function Page({ route }: { route: Route }) {
	switch (route.type) {
		case 'home':
			return <OverviewPage />;
		case 'page':
			return <DocPage page={route.page} />;
		default:
			return <NotFound title="No such page" backHref={homePath()} backLabel={`Back to ${model.name}`} />;
	}
}

export default function Docs() {
	const pathname = usePathname();
	const route = useMemo(() => resolveRoute(pathname), [pathname]);

	usePageMeta(titleOf(route), route, route.type === 'page' ? route.page.summary : undefined);

	return (
		<ImageSources.Provider value={imageUrl}>
			<DocsLayout activeSlug={activeSlug(route)}>
				<Page route={route} />
			</DocsLayout>
		</ImageSources.Provider>
	);
}
