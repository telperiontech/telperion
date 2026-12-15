import { CodeBlock, Panel } from '@osw/docs';
import { LabClient, LabFrame, useLabLink } from '@osw/lab/page';
import { Demo, LAB_CHANNEL, type DemoName } from '../../demos';
import { DEMO_COPY } from './demo-copy';

/** One lab frame of a demo, with its own link (and so its own height) */
function DemoFrame({ demo, frame, title }: { demo: DemoName; frame: string; title: string }) {
	const lab = useLabLink((loaded) => new LabClient(LAB_CHANNEL, loaded));

	return <LabFrame link={lab} params={Demo.params(demo, frame)} title={`${title}: live demo ${frame}`.trim()} initialHeight={240} />;
}

/**
 * A live demo: the code runs in lab frames on the remote's own origin (their IndexedDB,
 * BroadcastChannel and storage quota stay out of the shell), under the code they run. A demo of
 * changes between instances opens its frame twice.
 */
export function LabDemo({ demo }: { demo: DemoName }) {
	const copy = DEMO_COPY[demo];

	return (
		<Panel id={`demo-${demo}`} icon="play_circle" title={copy.title}>
			<CodeBlock code={copy.code} copyable={false} className="m-4" />
			{copy.frames.map((frame) => (
				<DemoFrame key={frame} demo={demo} frame={frame} title={copy.title} />
			))}
		</Panel>
	);
}
