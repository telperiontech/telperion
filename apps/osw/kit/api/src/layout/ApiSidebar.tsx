import { useMemo, useState } from 'react';
import { useSearchTracking } from '@osw/docs';
import { Icon } from '@osw/react';
import { useApiDocs } from '../config';
import { matchesQuery } from '../model';
import { GuideList } from './GuideList';

interface ApiSidebarProps {
	/** Entry or category id (or `guides/<id>`) of the current page, for the active state */
	activeId?: string;
	/** Called after a link is followed, e.g. to close the mobile drawer */
	onNavigate?: () => void;
}

const linkBase = 'block truncate rounded-md px-2 py-1 font-mono text-[13px] transition-colors';
const linkIdle = 'text-neutral-660 hover:bg-neutral-20 hover:text-neutral-900';
const linkActive = 'bg-secondary-70 font-medium text-secondary-710';

/** Searchable guide and module list, modules grouped by category */
export function ApiSidebar({ activeId, onNavigate }: ApiSidebarProps) {
	const { model, guides = [], entriesOf, docsPath } = useApiDocs();
	const [query, setQuery] = useState('');
	const matchingGuides = useMemo(() => guides.filter((guide) => guide.title.toLowerCase().includes(query.trim().toLowerCase())), [guides, query]);
	const groups = useMemo(
		() =>
			model.categories
				.map((category) => ({ category, entries: entriesOf(category).filter((entry) => matchesQuery(entry, query)) }))
				.filter((group) => group.entries.length),
		[model, entriesOf, query],
	);

	useSearchTracking(query, matchingGuides.length + groups.reduce((count, group) => count + group.entries.length, 0));

	return (
		<nav aria-label="Modules" className="text-sm">
			<label className="relative block">
				<span className="sr-only">Search modules</span>
				<span className="pointer-events-none absolute inset-y-0 left-2.5 grid place-items-center text-neutral-270">
					<Icon name="search" size={16} />
				</span>
				<input
					type="search"
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Search modules"
					className="w-full rounded-lg border border-neutral-40 bg-white py-2 pr-3 pl-8 text-sm text-neutral-900 placeholder:text-neutral-270 focus:border-secondary-240 focus:outline-none"
				/>
			</label>

			{!!matchingGuides.length && <GuideList guides={matchingGuides} activeId={activeId} onNavigate={onNavigate} />}

			{groups.map(({ category, entries }) => (
				<section key={category.id} className="mt-5">
					<a
						href={docsPath(category.id)}
						onClick={onNavigate}
						className={`block px-2 text-xs font-semibold tracking-wide uppercase ${activeId === category.id ? 'text-secondary-660' : 'text-neutral-550 hover:text-neutral-900'}`}
					>
						{category.title}
					</a>
					<ul className="mt-1.5 space-y-0.5">
						{entries.map((entry) => (
							<li key={entry.id}>
								<a
									href={docsPath(entry.id)}
									onClick={onNavigate}
									aria-current={activeId === entry.id ? 'page' : undefined}
									className={`${linkBase} ${activeId === entry.id ? linkActive : linkIdle}`}
								>
									{entry.primary.name}
								</a>
							</li>
						))}
					</ul>
				</section>
			))}

			{!groups.length && !matchingGuides.length && <p className="mt-5 px-2 text-neutral-550">No modules match “{query}”.</p>}
		</nav>
	);
}
