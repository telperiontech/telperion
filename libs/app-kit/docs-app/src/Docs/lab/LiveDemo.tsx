import { CodeBlock, Panel } from '@osw/docs';
import { LabClient, LabFrame, useLabLink } from '@osw/lab/page';
import { Demo, LAB_CHANNEL, type DemoName } from '../../demos';
import { DEMO_COPY } from './demo-copy';

/**
 * A live demo: the library runs in a lab frame on the remote's own origin, whose storage and locks it
 * uses, sized to its content, under the code it runs.
 */
export function LiveDemo({ demo }: { demo: DemoName }) {
	const lab = useLabLink((frame) => new LabClient(LAB_CHANNEL, frame));
	const { title, code, height } = DEMO_COPY[demo];

	return (
		<div className="mt-6">
			<Panel id={`demo-${demo}`} icon="play_circle" title={title}>
				<CodeBlock code={code} copyable={false} className="m-4" />
				<LabFrame link={lab} params={Demo.params(demo)} title={`${title}: live demo`} initialHeight={height} />
			</Panel>
		</div>
	);
}
