import { Panel, PanelAction } from '@osw/docs';
import { LabFrame, useLabLink } from '@osw/lab/page';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { useSubscribe } from '@telperion/react-utils/hooks/subscribe.hook';
import { catchError, EMPTY, from, mergeMap, Subject } from 'rxjs';
import { LabChannels, LabDemos, Scenario, type LabDemo, type ScenarioCall } from '../../scenarios';
import { ControlClient, LabSession } from './lab-session';
import { ScenarioForm } from './ScenarioForm';
import { WireLog } from './wire-log';
import { WireTable } from './WireTable';

const ROUTES: Record<LabDemo, { client: string; host: string }> = {
	iframe: { client: 'This page, in the shell', host: 'The lab frame below, on the remote’s origin' },
	worker: { client: 'The lab frame (asked by this page)', host: 'A worker the lab frame started' },
};

/**
 * A real messenger round trip, recorded on both ends: the requests are sent by the demo's
 * client, answered by its host in another realm, and every step is listed in the wire log.
 */
export function LiveDemo({ demo }: { demo: LabDemo }) {
	const lab = useLabLink((frame) => new ControlClient(LabChannels.control, frame));
	const session = useConstant(() => new LabSession(demo, lab));
	const sends$ = useConstant(() => new Subject<ScenarioCall>());
	const clears$ = useConstant(() => new Subject<void>());
	const log = useObservable(useConstant(() => WireLog.of(session.wire$, clears$)), []);

	// The wire log shows the outcome; a rejected single request must not surface as unhandled
	useSubscribe(
		useConstant(() => sends$.pipe(mergeMap((call) => from(session.run(call)).pipe(catchError(() => EMPTY))))),
		() => undefined,
	);

	return (
		<div className="mt-6 space-y-4">
			<Panel id={`demo-${demo}`} icon="send" title="Send requests">
				<dl className="grid gap-2 border-b border-neutral-40 px-4 py-3 text-xs sm:grid-cols-2">
					<div>
						<dt className="font-semibold text-neutral-900">Client</dt>
						<dd className="text-neutral-660">{ROUTES[demo].client}</dd>
					</div>
					<div>
						<dt className="font-semibold text-neutral-900">Host</dt>
						<dd className="text-neutral-660">{ROUTES[demo].host}</dd>
					</div>
				</dl>
				<div className="divide-y divide-neutral-20 px-4">
					{Scenario.names.map((name) => (
						<ScenarioForm key={name} name={name} onSend={(call) => sends$.next(call)} />
					))}
				</div>
				<LabFrame link={lab} params={{ [LabDemos.param]: demo }} title={`messenger ${demo} lab`} className="bg-neutral-10" />
			</Panel>

			<Panel
				id={`wire-${demo}`}
				icon="swap_horiz"
				title="Wire"
				actions={
					<PanelAction icon="delete_sweep" disabled={!log.length} onClick={() => clears$.next()}>
						Clear
					</PanelAction>
				}
			>
				<WireTable events={log} />
			</Panel>
		</div>
	);
}
