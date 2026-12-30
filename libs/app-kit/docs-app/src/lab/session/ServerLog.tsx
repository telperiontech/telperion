import type { ApiRecord } from '@osw/lab';

const isRenewal = ({ path }: ApiRecord) => path === '/auth/renew';

/** The requests the server answered since the last round began, with the renewals among them counted */
export function ServerLog({ log }: { log: readonly ApiRecord[] }) {
	return (
		<section className="lab-card" aria-label="Server log">
			<h3>What the server saw</h3>
			<ol className="lab-list">
				{log.map((record) => (
					<li key={record.id} className={isRenewal(record) ? 'lab-renewal' : undefined}>
						<code>
							{record.method} {record.path}
						</code>
						<span className={`lab-badge lab-badge-${record.status < 400 ? 'good' : 'bad'}`}>{record.status}</span>
						{record.note && <span className="lab-muted">{record.note}</span>}
					</li>
				))}
			</ol>
			<p className="lab-muted">{log.length ? `${log.length} requests, renewals: ${log.filter(isRenewal).length}` : 'No requests yet.'}</p>
		</section>
	);
}
