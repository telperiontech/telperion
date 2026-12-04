import { Icon } from '../ui';
import { Section } from './Section';

const behaviours = [
	{
		icon: 'travel_explore',
		title: 'Checks the catalog first',
		text: 'Before it writes a helper, an RxJS operator, a component or adds a dependency, Claude looks for a Telperion package that already does it.',
	},
	{
		icon: 'description',
		title: 'Reads the exact API',
		text: 'Each package has a reference file with every import path, its exports and their doc summaries, so imports come out right.',
	},
	{
		icon: 'verified',
		title: 'Trusts your installed version',
		text: 'When the package is installed, Claude confirms the API in node_modules: your version wins over the catalog.',
	},
	{
		icon: 'lightbulb',
		title: 'Suggests library additions',
		text: 'When code it writes could live in a library, it tells you which one and why. It never moves the code itself: you decide.',
	},
];

export function WhatItDoes() {
	return (
		<Section
			id="what-it-does"
			title="What changes in your sessions"
			lead="Nothing to call or remember: Claude loads the skill on its own whenever a task fits it, in any project."
		>
			<ul className="grid gap-4 sm:grid-cols-2">
				{behaviours.map((behaviour) => (
					<li key={behaviour.title} className="flex gap-4 rounded-xl border border-neutral-40 bg-white p-5">
						<span className="grid size-10 shrink-0 place-items-center rounded-lg border border-secondary-150 bg-secondary-70 text-secondary-670">
							<Icon name={behaviour.icon} size={22} />
						</span>
						<div>
							<h3 className="font-semibold text-neutral-900">{behaviour.title}</h3>
							<p className="mt-1 text-sm text-neutral-660">{behaviour.text}</p>
						</div>
					</li>
				))}
			</ul>
		</Section>
	);
}
