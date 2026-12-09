import { Markdown } from '@osw/docs';
import { useApiDocs } from '@osw/api';

interface GuideArticleProps {
	title: string;
	summary: string;
	/** Markdown of the page */
	source: string;
}

/** A guide page: breadcrumb, title and lead, then its markdown */
export function GuideArticle({ title, summary, source }: GuideArticleProps) {
	const { name, overviewPath } = useApiDocs();

	return (
		<article className="max-w-4xl">
			<nav aria-label="Breadcrumb" className="text-xs text-neutral-550">
				<a href={overviewPath()} className="hover:text-neutral-900">{name}</a>
				<span className="mx-1.5">/</span>
				Guides
			</nav>
			<h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
			<p className="mt-3 text-base text-neutral-660">{summary}</p>
			<Markdown source={source} size="base" headingTag="h2" anchors />
		</article>
	);
}
