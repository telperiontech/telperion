import { useState } from 'react';
import { useDebouncedEffect } from '@telperion/react-utils/hooks/debounced-effect.hook';
import { useUniqueId } from '@telperion/react-utils/hooks/unique-id.hook';

/** `useDebouncedEffect` runs once typing pauses, with the latest value */
export function DebounceDemo() {
	const id = useUniqueId('query-');
	const [query, setQuery] = useState('');
	const [renders, setRenders] = useState(0);
	const [runs, setRuns] = useState<readonly string[]>([]);

	useDebouncedEffect(() => setRuns((list) => [query, ...list].slice(0, 5)), [query], 400);

	return (
		<section className="lab-card">
			<label htmlFor={id} className="lab-label">
				Search
			</label>
			<input
				id={id}
				className="lab-input"
				placeholder="Type quickly…"
				onChange={(event) => {
					setQuery(event.target.value);
					setRenders((value) => value + 1);
				}}
			/>
			<p className="lab-muted">
				{renders} changes, {runs.length ? `the effect ran for:` : 'the effect has not run yet'}
			</p>
			<ol className="lab-log">
				{runs.map((run, index) => (
					<li key={`${index}-${run}`}>
						<code>"{run}"</code>
					</li>
				))}
			</ol>
		</section>
	);
}
