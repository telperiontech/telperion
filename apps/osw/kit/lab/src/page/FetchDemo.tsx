import { CodeBlock, Panel, PanelAction } from '@osw/docs';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { Subject } from 'rxjs';
import type { FetchDemoRequest } from '../fetch-demo';
import { FetchDemoClient } from './fetch-demo-client';
import { FetchDemoResultLog, type FetchDemoResult } from './fetch-demo-results';
import { LabFrame } from './LabFrame';
import { useLabLink } from './use-lab-link';

/** One request the docs page offers to send */
export interface FetchDemoCase<R extends FetchDemoRequest = FetchDemoRequest> {
	label: string;
	/** What the request carries besides its method and path, e.g. which token */
	detail?: string;
	request: R;
}

/** What the docs page shows of a demo: its title, the gist of its server app, and the requests to send it */
export interface FetchDemoCopy<R extends FetchDemoRequest = FetchDemoRequest> {
	title: string;
	code: string;
	cases: readonly FetchDemoCase<R>[];
}

interface FetchDemoProps<R extends FetchDemoRequest> {
	/** The lab channel of the remote (`LabChannel.of`), which its lab page's `FetchDemoHost` answers */
	channel: string;
	/** The demo's folder of the lab's `LabFetchServer` */
	demo: string;
	copy: FetchDemoCopy<R>;
}

const TONE: Record<FetchDemoResult['tone'], string> = {
	quiet: 'border-neutral-40 bg-neutral-10 text-neutral-660',
	good: 'border-success-150 bg-success-70 text-success-700',
	bad: 'border-danger-150 bg-danger-30 text-danger-760',
};

function CaseRow({ item, result, onSend }: { item: FetchDemoCase; result?: FetchDemoResult; onSend: () => void }) {
	return (
		<div className="grid gap-3 py-3 sm:grid-cols-[1fr_auto]">
			<div className="min-w-0">
				<p className="text-sm font-semibold text-neutral-900">{item.label}</p>
				<p className="mt-0.5 font-mono text-xs text-neutral-660">
					{item.request.method} /{item.request.path}
					{item.detail && <span className="font-sans text-neutral-550"> · {item.detail}</span>}
				</p>
				{result && (
					<div className="mt-2 flex min-w-0 flex-wrap items-start gap-2">
						<span className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${TONE[result.tone]}`}>{result.badge}</span>
						<code className="min-w-0 whitespace-pre-wrap break-all font-mono text-xs text-neutral-900">{result.body}</code>
					</div>
				)}
			</div>
			<div>
				<button
					type="button"
					onClick={onSend}
					className="rounded-md bg-primary-550 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-600"
				>
					Send
				</button>
			</div>
		</div>
	);
}

/**
 * A request demo: a real server app runs in the lab frame's Service Worker, on the remote's own
 * origin; the lab frame sends the requests listed here and the rows show what the app answered.
 */
export function FetchDemo<R extends FetchDemoRequest>({ channel, demo, copy }: FetchDemoProps<R>) {
	const lab = useLabLink((frame) => new FetchDemoClient(channel, frame));
	const sends$ = useConstant(() => new Subject<readonly number[]>());
	const results = useObservable(
		useConstant(() => FetchDemoResultLog.of(sends$, (index) => lab.client.send({ demo, request: copy.cases[index].request }))),
		{},
	);

	return (
		<div className="mt-6">
			<Panel
				id={`demo-${demo}`}
				icon="play_circle"
				title={copy.title}
				actions={
					<PanelAction icon="send" onClick={() => sends$.next(copy.cases.map((_, index) => index))}>
						Send all
					</PanelAction>
				}
			>
				<CodeBlock code={copy.code} copyable={false} className="m-4" />
				<div className="divide-y divide-neutral-20 border-t border-neutral-20 px-4">
					{copy.cases.map((item, index) => (
						<CaseRow key={item.label} item={item} result={results[index]} onSend={() => sends$.next([index])} />
					))}
				</div>
				<LabFrame link={lab} title={`${copy.title}: lab`} className="bg-neutral-10" />
			</Panel>
		</div>
	);
}
