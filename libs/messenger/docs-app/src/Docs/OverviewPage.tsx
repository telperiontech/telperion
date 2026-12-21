import { CodeBlock, CodeLine } from '@osw/docs';
import { EntryList, useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

const usage = `import { IframeMessageClient, Request } from '@telperion/messenger/iframe';

class Checkout extends IframeMessageClient {
  @Request('payment/confirm', { single: true })
  confirm(amount: number): Promise<boolean> {
    return null!; // the decorator sends the request
  }
}

const paid = await new Checkout('shop', frame).confirm(42);`;

export function OverviewPage() {
	const { model, docsPath, guidePath, entriesOf } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Requests between JavaScript contexts</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					Call a method in one context and handle it in another: a frame, a worker, another tab, a WebRTC peer or a
					Chrome extension. Requests are decorated method stubs, answers are RxJS Observables, one-way events go to everyone on the channel, and every transport
					works the same way. The iframe and worker guides send real requests you can watch on the wire.
				</p>
				<CodeLine code={`pnpm add ${model.packageName} rxjs`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
			</header>

			<section aria-labelledby="usage" className="mt-12">
				<h2 id="usage" className="text-lg font-semibold tracking-tight">A request is a method</h2>
				<p className="mt-1 text-sm text-neutral-660">
					The other side answers it with an <span className="font-mono">@Listen('payment/confirm')</span> handler.
				</p>
				<CodeBlock code={usage} copyable={false} className="mt-4" />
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
