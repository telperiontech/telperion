import { CodeBlock, CodeLine } from '@osw/docs';
import { EntryList, useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

const remote = `import type { MfeBootstrap } from '@telperion/mfe';
import { createRoot } from 'react-dom/client';

export const bootstrap: MfeBootstrap<ShellContext> = (host, { basePath, context }) => {
  const root = createRoot(host);

  root.render(<App basePath={basePath} shell={context} />);

  return () => root.unmount();
};`;
const shell = `import { browserNavigation, mountMfe } from '@telperion/mfe';

const subscription = mountMfe({
  load: () => import('./calendar/bootstrap'), // or Native Federation, Module Federation
  host: document.querySelector('main')!,
  basePath: '/calendar',
  navigation: browserNavigation(), // or your router
  setTitle: title => (document.title = title),
  contexts: { 1: () => shellContext },
}).subscribe(({ status }) => console.log(status)); // loading, then ready or error

subscription.unsubscribe(); // takes the remote down`;

export function OverviewPage() {
	const { model, guidePath } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Micro frontends as a contract and a stream</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					A remote is a function that starts an app in an element and returns what stops it. A shell mounts it by
					subscribing and takes it down by unsubscribing. Any framework on either side, any loader, one address bar
					for all, and nothing left behind when the user leaves early.
				</p>
				<CodeLine code={`pnpm add ${model.packageName} rxjs`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
			</header>

			<section aria-labelledby="remote" className="mt-12">
				<h2 id="remote" className="text-lg font-semibold tracking-tight">The remote exposes one function</h2>
				<p className="mt-1 text-sm text-neutral-660">Only a type is imported, so a remote gains no dependency at runtime.</p>
				<CodeBlock code={remote} copyable={false} className="mt-4" />
			</section>

			<section aria-labelledby="shell" className="mt-12">
				<h2 id="shell" className="text-lg font-semibold tracking-tight">The shell subscribes</h2>
				<p className="mt-1 text-sm text-neutral-660">Switching remotes and retrying are both a new subscription, so a switchMap does either.</p>
				<CodeBlock code={shell} copyable={false} className="mt-4" />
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

			<section aria-labelledby="reference" className="mt-12">
				<h2 id="reference" className="text-lg font-semibold tracking-tight">Reference</h2>
				<div className="mt-4">
					<EntryList entries={model.entries} />
				</div>
			</section>
		</div>
	);
}
