import { LabApi } from '@osw/lab/frame';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import type { DemoName } from '../demos';
import { DEMOS } from './demos';
import { LabServer } from './lab-server';

/**
 * One demo, rendered once the lab's API (its Service Worker) controls the frame: every demo waits
 * for it, so the fetch demos' first requests reach it.
 */
export function LabApp({ demo }: { demo: DemoName }) {
	const server = useObservable(LabServer.api.state$, LabApi.starting);
	const Demo = DEMOS[demo];

	return server.ready ? <Demo /> : <p className="lab-muted">{server.text}</p>;
}
