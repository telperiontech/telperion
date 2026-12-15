import type { ComponentType } from 'react';
import type { DemoName } from '../demos';
import { IndexedDbDemo } from './indexed-db/IndexedDbDemo';
import { StorageDemo } from './storage/StorageDemo';

/** The component each demo renders in its lab frame; `frame` is the label the docs page gave it */
const DEMOS: Record<DemoName, ComponentType<{ frame: string }>> = {
	'indexed-db': IndexedDbDemo,
	storage: StorageDemo,
};

export function LabApp({ name, frame }: { name: DemoName; frame: string }) {
	const Demo = DEMOS[name];

	return <Demo frame={frame} />;
}
