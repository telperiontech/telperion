import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { StorageLab } from './storage-lab';
import { UsageBar } from './UsageBar';

const PERSISTED: Record<string, string> = {
	true: 'persistent: kept under storage pressure',
	false: 'best-effort: the browser may clear it when the disk runs low',
	null: 'null: the API is unavailable',
};

/** The lab origin's quota and usage, read again every few seconds, and its persistence */
export function StorageDemo() {
	const lab = useConstant(() => new StorageLab());
	const state = useObservable(lab.state$, undefined);
	const missing = useObservable(lab.missing, false);

	return (
		<div className="lab-grid">
			<section className="lab-card" aria-label="Storage usage">
				<h3>for await (storageUsages({'{'} interval: {StorageLab.interval} {'}'}))</h3>
				{state === undefined && <p className="lab-muted">Reading…</p>}
				{state?.usage && <UsageBar usage={state.usage} />}
				{state && !state.usage && (
					<p className="lab-code">// ended without a value: navigator.storage is missing</p>
				)}
				<p className="lab-muted">The lab's origin, IndexedDB chunks of the other demo included. Browsers round both numbers.</p>
			</section>

			<section className="lab-card" aria-label="Persistence">
				<h3>persistStorage() · storagePersisted()</h3>
				<p className="lab-value">{state ? String(state.persisted) : '…'}</p>
				<p className="lab-muted">{state && PERSISTED[String(state.persisted)]}</p>
				<div className="lab-row">
					<button type="button" className="lab-button" onClick={() => lab.persists.next()}>persistStorage()</button>
				</div>
				<p className="lab-muted">Chrome decides without asking (site engagement, an installed app); Firefox shows a prompt.</p>
			</section>

			<label className="lab-choice lab-span">
				<input type="checkbox" checked={missing} onChange={(event) => lab.missing.next(event.target.checked)} />
				Simulate a context without <code>navigator.storage</code> (Node, an insecure <code>http:</code> page): every helper resolves with <code>null</code>
			</label>
		</div>
	);
}
