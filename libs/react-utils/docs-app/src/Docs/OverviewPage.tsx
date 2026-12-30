import { CodeBlock, CodeLine } from '@osw/docs';
import { EntryList, useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

const usage = `import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { useAutoFetch } from '@telperion/react-utils/hooks/fetch/auto-fetch.hook';
import { interval, map } from 'rxjs';

function Dashboard({ team }: { team: string }) {
  // An RxJS stream as state: subscribed while mounted
  const now = useObservable(useConstant(() => interval(1000).pipe(map(() => new Date()))), new Date());

  // Loads on mount and on every change of team; the request in flight is aborted
  const [members] = useAutoFetch<Member[], undefined, { team: string }>('/api/teams/{team}/members', { params: { team } }, [], [team]);

  return <p>{members.length} members at {now.toLocaleTimeString()}</p>;
}`;
/** What each part of the library builds on */
const PARTS: readonly { part: string; builtOn: string; imports: string }[] = [
	{ part: 'Hooks', builtOn: 'React, RxJS, fetch and @telperion/app-kit/action', imports: 'hooks/…' },
	{ part: 'Storage', builtOn: '@telperion/reactive-storage', imports: 'storage/…' },
	{ part: 'Form', builtOn: 'react-hook-form', imports: 'form/…' },
];

export function OverviewPage() {
	const { model, docsPath, guidePath, entriesOf } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">React hooks for streams, requests, storage and forms</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					RxJS Observables as component state, fetch with URL parameters and bearer token refresh, localStorage and
					sessionStorage keys that every component sees change, and forms on react-hook-form. Each module has its own
					import path, so a bundle carries only what it uses. The guides run every hook live.
				</p>
				<CodeLine code={`pnpm add ${model.packageName} rxjs`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
				<p className="mt-3 max-w-2xl text-sm text-neutral-550">
					The storage hooks also need <span className="font-mono">@telperion/reactive-storage</span>, the form components{' '}
					<span className="font-mono">react-hook-form</span>. Formerly published as <span className="font-mono">@thalesrc/react-utils</span>, with
					the same API.
				</p>
			</header>

			<section aria-labelledby="usage" className="mt-12">
				<h2 id="usage" className="text-lg font-semibold tracking-tight">Import what you use</h2>
				<p className="mt-1 text-sm text-neutral-660">Every hook and component has its own path; the category barrels import a whole part at once.</p>
				<CodeBlock code={usage} copyable={false} className="mt-4" />
			</section>

			<section aria-labelledby="parts" className="mt-12">
				<h2 id="parts" className="text-lg font-semibold tracking-tight">Three parts</h2>
				<div className="mt-4 overflow-x-auto rounded-xl border border-neutral-40">
					<table className="w-full text-left text-sm">
						<thead className="bg-neutral-10 text-xs font-semibold text-neutral-550">
							<tr>
								<th scope="col" className="px-4 py-2">Part</th>
								<th scope="col" className="px-4 py-2">Built on</th>
								<th scope="col" className="px-4 py-2">Import from</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-neutral-20">
							{PARTS.map((row) => (
								<tr key={row.part}>
									<th scope="row" className="px-4 py-2 font-medium text-neutral-900">{row.part}</th>
									<td className="px-4 py-2 text-neutral-660">{row.builtOn}</td>
									<td className="px-4 py-2 font-mono text-xs text-neutral-900">{`${model.packageName}/${row.imports}`}</td>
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
