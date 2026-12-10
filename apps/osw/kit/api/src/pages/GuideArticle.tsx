import { Fragment, type ReactNode } from 'react';
import { Markdown } from '@osw/docs';
import { useApiDocs } from '../config/context';

interface GuideArticleProps {
	title: string;
	summary: string;
	/** Markdown of the page; a `<!-- demo: <name> -->` line marks where `demos[name]` goes */
	source: string;
	/** Live demos by name, placed at their markers */
	demos?: Readonly<Record<string, ReactNode>>;
}

/** Splits the markdown at its demo markers: the captured names land at the odd indexes */
const DEMO_MARKER = /^<!-- demo: ([\w-]+) -->$/m;

/** A guide page (`ApiGuide.page`): breadcrumb, title and lead, then its markdown with live demos inside */
export function GuideArticle({ title, summary, source, demos = {} }: GuideArticleProps) {
	const { name, overviewPath } = useApiDocs();
	const parts = source.split(DEMO_MARKER);

	return (
		<article className="max-w-4xl">
			<nav aria-label="Breadcrumb" className="text-xs text-neutral-550">
				<a href={overviewPath()} className="hover:text-neutral-900">{name}</a>
				<span className="mx-1.5">/</span>
				Guides
			</nav>
			<h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
			<p className="mt-3 text-base text-neutral-660">{summary}</p>

			{parts.map((part, index) => (
				<Fragment key={index}>{index % 2 ? demos[part] : part.trim() && <Markdown source={part} size="base" headingTag="h2" anchors />}</Fragment>
			))}
		</article>
	);
}
