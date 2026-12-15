import type { LoggedChange } from './chunk-lab';
import { ChangeText } from './describe-change';

/** The changes other instances reported through `db.changes()`, newest first */
export function ChangeLog({ log }: { log: readonly LoggedChange[] }) {
	return (
		<section className="lab-card" aria-label="Changes from other instances">
			<h3>for await (db.changes())</h3>
			{log.length ? (
				<ol className="lab-log" aria-live="polite">
					{log.map(({ id, change }) => (
						<li key={id}>
							<span className="lab-method">{change.type}</span>
							<code>{change.store}</code>
							<span className="lab-muted">{ChangeText.of(change)}</span>
						</li>
					))}
				</ol>
			) : (
				<p className="lab-muted">Nothing yet. Write in the other frame: its commits arrive here over a BroadcastChannel.</p>
			)}
		</section>
	);
}
