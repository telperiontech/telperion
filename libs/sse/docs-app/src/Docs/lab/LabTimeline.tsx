import type { LabRecord, LabRecordKind } from '../../scenarios';

const TONE = {
	info: 'border-secondary-150 bg-secondary-70 text-secondary-710',
	good: 'border-success-150 bg-success-70 text-success-700',
	data: 'border-primary-150 bg-primary-70 text-primary-710',
	warn: 'border-warning-150 bg-warning-70 text-warning-760',
	bad: 'border-danger-150 bg-danger-30 text-danger-760',
	quiet: 'border-neutral-40 bg-neutral-10 text-neutral-660',
};
const KIND_TONES: Record<LabRecordKind, string> = {
	run: TONE.info,
	open: TONE.good,
	event: TONE.data,
	reconnecting: TONE.warn,
	error: TONE.bad,
	complete: TONE.quiet,
	stopped: TONE.quiet,
	request: TONE.info,
	refused: TONE.bad,
	bytes: TONE.data,
	closed: TONE.quiet,
	broke: TONE.bad,
	aborted: TONE.quiet,
};
/** Raw bytes with their line ends visible */
const showLineEnds = (text: string) => text.replace(/\n/g, '↵\n').replace(/\n$/, '');

function Step({ record }: { record: LabRecord }) {
	return (
		<div className="min-w-0">
			<div className="flex flex-wrap items-center gap-1.5">
				<span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${KIND_TONES[record.kind]}`}>{record.kind}</span>
				<span className="font-mono text-xs text-neutral-900">{record.label}</span>
			</div>
			{record.detail !== undefined && (
				<pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-all font-mono text-xs text-neutral-660">
					{record.kind === 'bytes' ? showLineEnds(record.detail) : record.detail}
				</pre>
			)}
		</div>
	);
}

/** The timeline as two lanes: what the `SseClient` emitted, and what the server received and wrote */
export function LabTimeline({ records }: { records: readonly LabRecord[] }) {
	const start = records[0]?.at ?? 0;

	return (
		<div role="table" aria-label="Timeline" className="text-sm">
			<div role="row" className="grid grid-cols-[4.5rem_1fr_1fr] gap-3 border-b border-neutral-40 px-4 py-2 text-xs font-semibold text-neutral-550">
				<span role="columnheader">Time</span>
				<span role="columnheader">Client</span>
				<span role="columnheader">Server</span>
			</div>
			<div role="rowgroup" className="max-h-96 overflow-y-auto">
				{records.map((record) => (
					<div key={record.id} role="row" className="grid grid-cols-[4.5rem_1fr_1fr] gap-3 border-b border-neutral-20 px-4 py-2 last:border-b-0">
						<span role="cell" className="font-mono text-xs text-neutral-550 tabular-nums">+{Math.round(record.at - start)} ms</span>
						<span role="cell">{record.side === 'client' && <Step record={record} />}</span>
						<span role="cell">{record.side === 'server' && <Step record={record} />}</span>
					</div>
				))}
				{!records.length && <p className="px-4 py-6 text-center text-sm text-neutral-550">Run a scenario to watch the stream.</p>}
			</div>
		</div>
	);
}
