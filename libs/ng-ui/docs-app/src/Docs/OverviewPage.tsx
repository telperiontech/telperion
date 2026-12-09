import { CodeBlock, CodeLine } from '@osw/docs';
import { EntryList, useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

const usage = `import { Component } from '@angular/core';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { FieldModule } from '@telperion/ng-ui/form/field';

@Component({
  selector: 'app-invite',
  imports: [FieldModule],
  template: \`
    <form (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">
      <tui-field label="Email" hint="We send the invitation here">
        <input type="email" name="email" ngModel required email />
      </tui-field>
      <tui-check-group label="Teams" name="teams" ngModel required>
        @for (team of teams; track team) {
          <tui-check-field [label]="team"><input type="checkbox" tngCheckOption [value]="team" /></tui-check-field>
        }
      </tui-check-group>
      <button type="submit" [disabled]="invite.pending()">Invite</button>
    </form>
  \`,
})
export class Invite {
  protected readonly teams = ['Design', 'Platform', 'Support'];

  // The form hands over { email, teams } only when it is valid
  readonly invite = actionSignal({
    request: (body: { email: string; teams: string[] }, { http }) => http.post('/api/invites', body),
  });
}`;

export function OverviewPage() {
	const { model, docsPath, guidePath, entriesOf } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Angular fields that read the form</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					Labelled fields, checkbox groups, segmented choices and a pager for template-driven forms. Each field shows the
					required marker, the hint and the first error of its control, read from <span className="font-mono">NgModel</span>, so
					validators are written once and the component holds no form state. Styled with Tailwind v4 on your theme.
				</p>
				<CodeLine code={`pnpm add ${model.packageName} @telperion/ng-pack`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
				<p className="mt-3 max-w-2xl text-sm text-neutral-550">
					Peer dependencies: <span className="font-mono">@angular/core</span>, <span className="font-mono">@angular/common</span>,{' '}
					<span className="font-mono">@angular/forms</span>, <span className="font-mono">rxjs</span> and{' '}
					<span className="font-mono">@telperion/ng-pack</span>. Your app runs Tailwind v4 and scans the package (see{' '}
					<a href={guidePath('getting-started')} className="text-secondary-660 hover:underline">Getting started</a>).
				</p>
			</header>

			<section aria-labelledby="usage" className="mt-12">
				<h2 id="usage" className="text-lg font-semibold tracking-tight">Validators once, on the control</h2>
				<p className="mt-1 text-sm text-neutral-660">
					The fields read <span className="font-mono">required</span>, <span className="font-mono">email</span> and the rest from
					the controls; the form hands its valid value to an action.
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
