import { CodeBlock, CodeLine } from '@osw/docs';
import { EntryList, useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

const usage = `import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { ResetOnDirective, ValidSubmitDirective } from '@telperion/ng-pack/forms';

@Component({
  selector: 'app-members',
  imports: [FormsModule, ValidSubmitDirective, ResetOnDirective],
  template: \`
    <form (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">
      <input type="email" name="email" ngModel required email />
      <button type="submit" [disabled]="invite.pending()">Invite</button>
    </form>
    @for (member of members(); track member.id) {
      <li>{{ member.email }}</li>
    }
  \`,
})
export class Members {
  // A request as a signal
  readonly members = fetcherSignal<Member[]>({ url: '/api/members', fallback: [] });

  // A mutation that reloads the list once it succeeded
  readonly invite = actionSignal({
    request: (body: { email: string }, { http }) => http.post<Member>('/api/members', body),
    reloads: [this.members],
  });
}`;

export function OverviewPage() {
	const { model, docsPath, guidePath, entriesOf } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Angular utilities built on signals</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					Requests and mutations as signals, an HttpClient interceptor with one shared token refresh, Server-Sent Events,
					storage keys as signals, and directives that keep template-driven form logic in the template. Each part is a
					secondary entry point, so a bundle carries only what it imports.
				</p>
				<CodeLine code={`pnpm add ${model.packageName}`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
				<p className="mt-3 max-w-2xl text-sm text-neutral-550">
					Peer dependencies: <span className="font-mono">@angular/core</span>, <span className="font-mono">@angular/common</span>,{' '}
					<span className="font-mono">@angular/forms</span>, <span className="font-mono">@angular/platform-browser</span> and{' '}
					<span className="font-mono">rxjs</span>; <span className="font-mono">@angular/router</span> only for the SEO entry point.
				</p>
			</header>

			<section aria-labelledby="usage" className="mt-12">
				<h2 id="usage" className="text-lg font-semibold tracking-tight">State derived, not set</h2>
				<p className="mt-1 text-sm text-neutral-660">
					The form hands its value over, the action runs it, and the list reloads: no flags in the component.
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
					<p className="mt-1 text-sm text-neutral-660">
						{category.description} <span className="font-mono text-xs text-neutral-550">{`${model.packageName}/${category.id}`}</span>
					</p>
					<div className="mt-4">
						<EntryList entries={entriesOf(category)} />
					</div>
				</section>
			))}
		</div>
	);
}
