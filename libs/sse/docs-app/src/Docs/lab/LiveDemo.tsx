import { CodeBlock, Panel, PanelAction } from '@osw/docs';
import { LabFrame, useLabLink } from '@osw/lab/page';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { useSubscribe } from '@telperion/react-utils/hooks/subscribe.hook';
import { catchError, EMPTY, from, mergeMap, Subject } from 'rxjs';
import { LAB_CHANNEL, type ScenarioName } from '../../scenarios';
import { LabLog } from './lab-log';
import { LabTimeline } from './LabTimeline';
import { SCENARIO_COPY } from './scenario-copy';
import { SseLabClient } from './sse-lab-client';

type Command = { type: 'run'; name: ScenarioName } | { type: 'stop' } | { type: 'drop' };

/**
 * Real event streams, recorded on both ends: the lab frame's `SseClient` connects to the lab's
 * Service Worker, which plays the server; the timeline lists what each end did.
 */
export function LiveDemo({ scenarios }: { scenarios: readonly ScenarioName[] }) {
	const lab = useLabLink((frame) => new SseLabClient(LAB_CHANNEL, frame));
	const commands$ = useConstant(() => new Subject<Command>());
	const clears$ = useConstant(() => new Subject<void>());
	const log = useObservable(useConstant(() => LabLog.of(lab.client.log$, clears$)), []);
	const id = scenarios.join('-');

	// The timeline shows the outcome; a failed command must not surface as unhandled
	useSubscribe(
		useConstant(() =>
			commands$.pipe(
				mergeMap((command) =>
					from(command.type === 'run' ? lab.client.run(command.name) : lab.client[command.type]()).pipe(catchError(() => EMPTY)),
				),
			),
		),
		() => undefined,
	);

	return (
		<div className="mt-6 space-y-4">
			<Panel
				id={`demo-${id}`}
				icon="play_circle"
				title="Run a stream"
				actions={
					<>
						<PanelAction icon="stop" onClick={() => commands$.next({ type: 'stop' })}>
							Stop
						</PanelAction>
						<PanelAction icon="link_off" onClick={() => commands$.next({ type: 'drop' })}>
							Drop connection
						</PanelAction>
					</>
				}
			>
				<div className="divide-y divide-neutral-20 px-4">
					{scenarios.map((name) => (
						<div key={name} className="grid gap-3 py-3 lg:grid-cols-[1fr_auto]">
							<div className="min-w-0">
								<p className="text-sm font-semibold text-neutral-900">{SCENARIO_COPY[name].title}</p>
								<p className="mt-0.5 text-xs text-neutral-550">Server: {SCENARIO_COPY[name].server}</p>
								<CodeBlock code={SCENARIO_COPY[name].client} copyable={false} className="mt-2" />
							</div>
							<div>
								<button
									type="button"
									onClick={() => commands$.next({ type: 'run', name })}
									className="rounded-md bg-primary-550 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-600"
								>
									Run {name}
								</button>
							</div>
						</div>
					))}
				</div>
				<LabFrame link={lab} title="sse lab" className="bg-neutral-10" />
			</Panel>

			<Panel
				id={`timeline-${id}`}
				icon="timeline"
				title="Timeline"
				actions={
					<PanelAction icon="delete_sweep" disabled={!log.length} onClick={() => clears$.next()}>
						Clear
					</PanelAction>
				}
			>
				<LabTimeline records={log} />
			</Panel>
		</div>
	);
}
