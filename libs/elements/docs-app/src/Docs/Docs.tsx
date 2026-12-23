import { useMemo } from 'react';
import { overviewTitle, pageTitle, plainText, usePageMeta } from '@osw/docs';
import { usePathname } from '@osw/react';
import { EntryPage } from './entry';
import { HomePage } from './home';
import { DocsLayout, EntryLayout } from './layout';
import { NotFoundPage } from './pages';
import { PlaygroundPage } from './playground';
import { resolveRoute, type Route } from './routing';

function titleOf(route: Route): string {
	switch (route.type) {
		case 'entry':
			return pageTitle(route.entry.title, 'elements');
		case 'playground':
			return pageTitle(route.story.name, route.entry.title, 'elements');
		default:
			return overviewTitle('elements');
	}
}

function Page({ route }: { route: Route }) {
	switch (route.type) {
		case 'home':
			return <HomePage />;
		case 'entry':
			return (
				<EntryLayout activeEntryId={route.entry.id}>
					<EntryPage entry={route.entry} />
				</EntryLayout>
			);
		case 'playground':
			return (
				<EntryLayout activeEntryId={route.entry.id} activeStoryId={route.story.id}>
					{/* Keyed so each story starts from its own args (and the query string) */}
					<PlaygroundPage key={`${route.entry.id}/${route.story.id}`} entry={route.entry} component={route.component} story={route.story} />
				</EntryLayout>
			);
		default:
			return <NotFoundPage />;
	}
}

export default function Docs() {
	const pathname = usePathname();
	const route = useMemo(() => resolveRoute(pathname), [pathname]);

	usePageMeta(titleOf(route), route, 'entry' in route ? plainText(route.entry.summary) : undefined);

	return (
		<DocsLayout>
			<Page route={route} />
		</DocsLayout>
	);
}
