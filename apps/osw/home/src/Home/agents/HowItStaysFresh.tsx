import { claudePlugin } from '../data';
import { ExternalLink, Icon } from '../ui';
import { Section } from './Section';

const sources = [
	'Package manifests',
	'Import paths from the workspace tsconfig',
	'TypeScript exports and their doc comments',
	'Nx executors',
	'Go package docs',
];

export function HowItStaysFresh() {
	return (
		<Section
			id="how-it-stays-fresh"
			title="Generated from the source, checked in CI"
			lead="Nobody writes the catalog by hand. It is generated from the libraries themselves, and a pull request that changes a public API without regenerating it fails CI."
		>
			<div className="flex flex-col gap-6 rounded-xl border border-neutral-40 bg-neutral-10 p-6 md:flex-row md:items-center">
				<ul className="flex flex-1 flex-wrap gap-2">
					{sources.map((source) => (
						<li key={source} className="rounded-full border border-neutral-40 bg-white px-3 py-1 text-sm text-neutral-700">
							{source}
						</li>
					))}
				</ul>
				<ExternalLink
					href={claudePlugin.docsUrl}
					className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-secondary-660 hover:underline"
				>
					How the plugin is built
					<Icon name="arrow_outward" size={14} />
				</ExternalLink>
			</div>
		</Section>
	);
}
