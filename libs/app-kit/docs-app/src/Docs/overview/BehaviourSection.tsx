import { CodeBlock } from '@osw/docs';
import type { Behaviour } from './behaviours';

/** One behaviour on the overview page: what it is, its usage, what it takes care of and its framework layers */
export function BehaviourSection({ id, title, text, usage, parts, layers }: Behaviour) {
	return (
		<section aria-labelledby={id} className="mt-12">
			<h2 id={id} className="text-xl font-semibold tracking-tight">{title}</h2>
			<p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-660">{text}</p>
			<CodeBlock code={usage} copyable={false} className="mt-4" />
			<div className="mt-4 overflow-x-auto rounded-xl border border-neutral-40">
				<table className="w-full text-left text-sm">
					<thead className="bg-neutral-10 text-xs font-semibold text-neutral-550">
						<tr>
							<th scope="col" className="px-4 py-2">What you would write yourself</th>
							<th scope="col" className="px-4 py-2">What it is here</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-neutral-20">
						{parts.map(({ need, here }) => (
							<tr key={need}>
								<th scope="row" className="px-4 py-2 font-medium text-neutral-900">{need}</th>
								<td className="px-4 py-2 text-neutral-660">{here}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-660">
				{layers.map(({ framework, name, path }) => (
					<li key={framework}>
						{framework}: <a href={path} className="font-medium text-secondary-660 hover:underline">{name}</a>
					</li>
				))}
			</ul>
		</section>
	);
}
