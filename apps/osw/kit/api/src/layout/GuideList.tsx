import { useApiDocs, type ApiGuide } from '../config';

interface GuideListProps {
	guides: readonly ApiGuide[];
	/** `guides/<id>` of the current page, for the active state */
	activeId?: string;
	onNavigate?: () => void;
}

const linkBase = 'block truncate rounded-md px-2 py-1 text-[13px] transition-colors';
const linkIdle = 'text-neutral-660 hover:bg-neutral-20 hover:text-neutral-900';
const linkActive = 'bg-secondary-70 font-medium text-secondary-710';

/** The sidebar's "Guides" group, above the module categories */
export function GuideList({ guides, activeId, onNavigate }: GuideListProps) {
	const { guidePath } = useApiDocs();

	return (
		<section className="mt-5">
			<p className="px-2 text-xs font-semibold tracking-wide text-neutral-550 uppercase">Guides</p>
			<ul className="mt-1.5 space-y-0.5">
				{guides.map((guide) => {
					const active = activeId === `guides/${guide.id}`;

					return (
						<li key={guide.id}>
							<a
								href={guidePath(guide.id)}
								onClick={onNavigate}
								aria-current={active ? 'page' : undefined}
								className={`${linkBase} ${active ? linkActive : linkIdle}`}
							>
								{guide.title}
							</a>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
