import type { RealmWireEvent, WireKind } from '../../wire';

const KIND_STYLES: Record<WireKind, string> = {
	request: 'border-secondary-150 bg-secondary-70 text-secondary-710',
	received: 'border-primary-150 bg-primary-70 text-primary-710',
	value: 'border-success-150 bg-success-70 text-success-700',
	complete: 'border-neutral-40 bg-neutral-10 text-neutral-660',
	error: 'border-danger-150 bg-danger-30 text-danger-760',
};
const KIND_LABELS: Record<WireKind, string> = {
	request: 'request →',
	received: '→ received',
	value: 'value',
	complete: 'complete',
	error: 'error',
};

function Step({ event }: { event: RealmWireEvent }) {
	return (
		<div className="min-w-0">
			<div className="flex flex-wrap items-center gap-1.5">
				<span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${KIND_STYLES[event.kind]}`}>{KIND_LABELS[event.kind]}</span>
				<span className="font-mono text-xs text-neutral-900">{event.path}</span>
				<span className="text-[11px] text-neutral-550">in {event.realm}</span>
			</div>
			{event.data !== undefined && <p className="mt-1 truncate font-mono text-xs text-neutral-660" title={event.data}>{event.data}</p>}
		</div>
	);
}

/** The wire log as two lanes: what the client did and saw, and what the host received and answered */
export function WireTable({ events }: { events: readonly RealmWireEvent[] }) {
	const start = events[0]?.at ?? 0;

	return (
		<div role="table" aria-label="Wire log" className="text-sm">
			<div role="row" className="grid grid-cols-[4.5rem_1fr_1fr] gap-3 border-b border-neutral-40 px-4 py-2 text-xs font-semibold text-neutral-550">
				<span role="columnheader">Time</span>
				<span role="columnheader">Client</span>
				<span role="columnheader">Host</span>
			</div>
			<div role="rowgroup" className="max-h-80 overflow-y-auto">
				{events.map((event) => (
					<div key={event.id} role="row" className="grid grid-cols-[4.5rem_1fr_1fr] gap-3 border-b border-neutral-20 px-4 py-2 last:border-b-0">
						<span role="cell" className="font-mono text-xs text-neutral-550 tabular-nums">+{Math.round(event.at - start)} ms</span>
						<span role="cell">{event.side === 'client' && <Step event={event} />}</span>
						<span role="cell">{event.side === 'host' && <Step event={event} />}</span>
					</div>
				))}
				{!events.length && <p className="px-4 py-6 text-center text-sm text-neutral-550">Send a request to watch it travel.</p>}
			</div>
		</div>
	);
}
