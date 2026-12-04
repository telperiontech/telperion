import { useMemo } from 'react';
import { ImageSources, NotFound, usePageMeta } from '@osw/docs';
import { usePathname } from '@osw/react';
import { DocsLayout } from './layout';
import { imageUrl, model } from './model';
import { DocPage, OverviewPage } from './pages';
import { homePath, resolveRoute, type Route } from './routing';

function pageTitle(route: Route): string {
	if (route.type === 'page') return `${route.page.title} · ${model.name}`;

	return `${model.name} · Telperion Open Source`;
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

	usePageMeta(pageTitle(route), route);

	return (
		<ImageSources.Provider value={imageUrl}>
			<DocsLayout activeSlug={activeSlug(route)}>
				<Page route={route} />
			</DocsLayout>
		</ImageSources.Provider>
	);
}
