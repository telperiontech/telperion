import type { ReactNode } from 'react';

interface SectionProps {
	id: string;
	title: string;
	lead?: ReactNode;
	children: ReactNode;
}

/** A titled block of the agents page, labelled by its heading and reachable as `#id` */
export function Section({ id, title, lead, children }: SectionProps) {
	const headingId = `${id}-title`;

	return (
		<section id={id} aria-labelledby={headingId} className="mx-auto w-full max-w-5xl scroll-mt-20">
			<h2 id={headingId} className="text-2xl font-semibold tracking-tight text-neutral-900">
				{title}
			</h2>
			{lead && <p className="mt-2 max-w-3xl text-pretty text-neutral-660">{lead}</p>}
			<div className="mt-8">{children}</div>
		</section>
	);
}
