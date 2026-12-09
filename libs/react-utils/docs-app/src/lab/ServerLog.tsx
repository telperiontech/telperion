import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { LabServer } from './lab-server';

/** The requests the demo API answered for this frame, newest first */
export function ServerLog() {
	const log = useObservable(LabServer.api.log$, []);

	return (
		<section className="lab-card" aria-label="Server log">
			<h3>Server log</h3>
			<ol className="lab-log">
				{log.map((record) => (
					<li key={record.id}>
						<span className="lab-method">{record.method}</span>
						<code>{record.path}</code>
						<span className={`lab-status lab-status-${Math.floor(record.status / 100)}xx`}>{record.status}</span>
						{record.note && <span className="lab-muted">{record.note}</span>}
					</li>
				))}
			</ol>
			{!log.length && <p className="lab-muted">No requests yet.</p>}
		</section>
	);
}
