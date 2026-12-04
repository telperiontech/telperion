import { CodeBlock, CodeLine } from '@osw/docs';
import { EntryList, useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

const usage = `import { SseClient } from '@telperion/sse';

const client = new SseClient();

// An Observable of { type, data, id }; unsubscribing closes the connection
client.events('/api/events', { headers: { authorization: \`Bearer \${token}\` } })
  .subscribe(event => console.log(event.type, event.data));

// Or with for await; leaving the loop closes the connection
for await (const event of client.events('/api/jobs/42')) {
  if (event.type === 'done') break;
}`;
/** What `EventSource` cannot do, and what this client does instead */
const COMPARISON: readonly { need: string; eventSource: string; sse: string }[] = [
	{ need: 'Authorization header', eventSource: 'No headers; tokens end up in the URL', sse: 'Any header, any fetch option' },
	{ need: 'POST with a body', eventSource: 'GET only', sse: 'Any method and body' },
	{ need: 'Why it failed', eventSource: 'An error event, no details', sse: 'SseResponseError with the Response, or the network error' },
	{ need: 'Fresh token per reconnection', eventSource: 'Not possible', sse: 'Interceptors run on every attempt' },
	{ need: 'Resume after a stored event', eventSource: 'Only on its own reconnections', sse: 'lastEventId on the first connection too' },
	{ need: 'Reconnection pace', eventSource: 'Fixed by the browser', sse: 'delay, when and count options' },
];

export function OverviewPage() {
	const { model, docsPath, guidePath, entriesOf } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Server-Sent Events over fetch</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					A spec-compliant event stream parser, a writer that streams events as a <span className="font-mono">Response</span>, and a client with headers, interceptors, reconnection and Last-Event-ID
					resume. Streams are RxJS Observables that <span className="font-mono">for await</span> can read too. Works in
					browsers, workers, Deno and Node.js 20 or later. The guides run real streams you can watch on both ends.
				</p>
				<CodeLine code={`pnpm add ${model.packageName} rxjs`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
			</header>

			<section aria-labelledby="usage" className="mt-12">
				<h2 id="usage" className="text-lg font-semibold tracking-tight">A stream is an Observable</h2>
				<p className="mt-1 text-sm text-neutral-660">Streams are cold: each subscription opens its own connection.</p>
				<CodeBlock code={usage} copyable={false} className="mt-4" />
			</section>

			<section aria-labelledby="why" className="mt-12">
				<h2 id="why" className="text-lg font-semibold tracking-tight">Why not EventSource?</h2>
				<div className="mt-4 overflow-x-auto rounded-xl border border-neutral-40">
					<table className="w-full text-left text-sm">
						<thead className="bg-neutral-10 text-xs font-semibold text-neutral-550">
							<tr>
								<th scope="col" className="px-4 py-2">You need</th>
								<th scope="col" className="px-4 py-2">EventSource</th>
								<th scope="col" className="px-4 py-2">{model.packageName}</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-neutral-20">
							{COMPARISON.map((row) => (
								<tr key={row.need}>
									<th scope="row" className="px-4 py-2 font-medium text-neutral-900">{row.need}</th>
									<td className="px-4 py-2 text-neutral-660">{row.eventSource}</td>
									<td className="px-4 py-2 text-neutral-900">{row.sse}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>

			<section aria-labelledby="guides" className="mt-12">
				<h2 id="guides" className="text-lg font-semibold tracking-tight">Guides</h2>
				<ul className="mt-4 grid gap-3 sm:grid-cols-2">
					{GUIDE_CATALOG.map((guide) => (
						<li key={guide.id}>
							<a href={guidePath(guide.id)} className="block h-full rounded-xl border border-neutral-40 p-4 transition-colors hover:border-secondary-240">
								<span className="text-sm font-semibold text-neutral-900">{guide.title}</span>
								<span className="mt-1 block text-sm text-neutral-660">{guide.summary}</span>
							</a>
						</li>
					))}
				</ul>
			</section>

			{model.categories.map((category) => (
				<section key={category.id} aria-labelledby={`category-${category.id}`} className="mt-12">
					<h2 id={`category-${category.id}`} className="text-lg font-semibold tracking-tight">
						<a href={docsPath(category.id)} className="hover:text-secondary-660">{category.title}</a>
					</h2>
					{category.description && <p className="mt-1 text-sm text-neutral-660">{category.description}</p>}
					<div className="mt-4">
						<EntryList entries={entriesOf(category)} />
					</div>
				</section>
			))}
		</div>
	);
}
