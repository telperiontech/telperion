import { usePageMeta } from '@osw/docs';
import { AgentsPage } from './agents';
import { AGENTS_PATH } from './data';
import { Catalog } from './catalog';
import { Hero } from './hero';
import { usePathname } from './ui';

/** The shell's default title, restored on `/` after visiting another page */
const SITE_TITLE = 'Telperion Open Source';

function Landing() {
	usePageMeta(SITE_TITLE, Landing);

	return (
		<>
			<Hero />
			<Catalog />
		</>
	);
}

/**
 * The shell provides the header and footer; home uses their fallback content and projects nothing.
 * The shell mounts home on `/` and `/ai`; the path picks the page.
 */
export default function Home() {
	const Page = usePathname().startsWith(AGENTS_PATH) ? AgentsPage : Landing;

	return (
		<main>
			<Page />
		</main>
	);
}
