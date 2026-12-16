import type { ComponentType } from 'react';
import type { DocsEntry } from '@osw/api';
import { DomCloneDemo } from './dom-clone/DomCloneDemo';
import { GetParentsDemo } from './get-parents/GetParentsDemo';
import { LabDemo } from './lab';

interface Demo {
	component: ComponentType;
	description: string;
}

/** Demos that run in lab frames, on the remote's own origin */
const IndexedDbDemo = () => <LabDemo demo="indexed-db" />;
const StorageDemo = () => <LabDemo demo="storage" />;
/** One demo for the three storage helpers */
const storage: Demo = {
	component: StorageDemo,
	description:
		'Usage and quota of the demo frame\'s origin, read again every 2 seconds, and its persistence. Hide navigator.storage to see the null every helper gives without the API.',
};
/** Live demo per entry id; entries without one show nothing */
const demos: Record<string, Demo> = {
	'element/dom-clone': {
		component: DomCloneDemo,
		description: 'Change the source card on the left. The real DomClone mirrors each change onto the clone on the right.',
	},
	'element/get-parents': {
		component: GetParentsDemo,
		description: 'Pick an element, then pull ancestors from the generator one at a time. Nothing is walked until you ask for it.',
	},
	'indexed-db/indexed-db': {
		component: IndexedDbDemo,
		description:
			'Two frames open the same database. Write chunks in one: the other hears the keys through changes() and lists them again with for await. Then open a newer version and watch both become outdated.',
	},
	'storage/storage-usage': storage,
	'storage/storage-usages': storage,
	'storage/storage-persistence': storage,
};

/** The "Try it" section of an entry page */
export function EntryShowcase({ entry }: { entry: DocsEntry }) {
	const demo = demos[entry.id];

	if (!demo) return null;

	const Demo = demo.component;

	return (
		<section aria-labelledby="try-it" className="mt-10">
			<h2 id="try-it" className="text-lg font-semibold tracking-tight">Try it</h2>
			<p className="mt-1 text-sm text-neutral-660">{demo.description}</p>
			<div className="mt-4">
				<Demo />
			</div>
		</section>
	);
}
