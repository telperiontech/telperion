import { FetchDemo } from '@osw/lab/page';
import { LAB_CHANNEL, type DemoName } from '../../demos';
import { DEMO_COPY } from './demo-copy';

/** A live demo: a small app on node-utils in the lab frame's Service Worker answers the requests the page lists */
export function LiveDemo({ demo }: { demo: DemoName }) {
	return <FetchDemo channel={LAB_CHANNEL} demo={demo} copy={DEMO_COPY[demo]} />;
}
