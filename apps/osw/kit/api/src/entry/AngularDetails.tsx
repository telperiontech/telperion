import { Inline } from '@osw/docs';
import type { BindingKind, DocsAngular } from '../model';

interface AngularDetailsProps {
	angular?: DocsAngular;
}

/** How a template uses it, by kind: a pipe by its name, a component or directive by its selector */
const USAGE: Record<DocsAngular['kind'], (angular: DocsAngular) => string> = {
	component: (angular) => angular.selector,
	directive: (angular) => angular.selector,
	pipe: (angular) => `{{ value | ${angular.selector} }}`,
};
/** The template syntax of each binding kind */
const BINDING_SYNTAX: Record<BindingKind, (name: string) => string> = {
	input: (name) => `[${name}]`,
	output: (name) => `(${name})`,
	model: (name) => `[(${name})]`,
};

/** What a template writes to use an Angular component, directive or pipe: its selector, `exportAs` and bindings */
export function AngularDetails({ angular }: AngularDetailsProps) {
	if (!angular) return null;

	return (
		<div className="mt-6">
			<h3 className="text-xs font-semibold tracking-wide text-neutral-550 uppercase">In templates</h3>
			<dl className="mt-2 divide-y divide-neutral-40 rounded-lg border border-neutral-40 text-sm">
				<div className="grid gap-1 px-4 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
					<dt className="text-neutral-550 capitalize">{angular.kind}</dt>
					<dd><code className="font-mono text-[13px] text-neutral-900">{USAGE[angular.kind](angular)}</code></dd>
				</div>
				{angular.exportAs && (
					<div className="grid gap-1 px-4 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
						<dt className="text-neutral-550">Export as</dt>
						<dd><code className="font-mono text-[13px] text-neutral-900">#ref="{angular.exportAs}"</code></dd>
					</div>
				)}
				{angular.bindings.map((binding) => (
					<div key={binding.name} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
						<dt className="font-mono text-[13px] font-medium break-all text-neutral-900">{BINDING_SYNTAX[binding.kind](binding.name)}</dt>
						<dd className="space-y-1 text-neutral-660">
							<div className="flex flex-wrap items-baseline gap-2">
								<code className="font-mono text-[12px] text-neutral-660">{binding.type}</code>
								{binding.required && <span className="rounded-full border border-neutral-40 bg-neutral-10 px-2 text-[11px] font-medium text-neutral-660">required</span>}
							</div>
							{binding.summary && <p><Inline text={binding.summary} /></p>}
						</dd>
					</div>
				))}
			</dl>
		</div>
	);
}
