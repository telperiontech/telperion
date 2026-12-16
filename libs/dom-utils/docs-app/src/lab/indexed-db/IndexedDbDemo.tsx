import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { ChangeLog } from './ChangeLog';
import { ChunkDb } from './chunk-db';
import { ChunkLab } from './chunk-lab';
import { ChunkList } from './ChunkList';

/**
 * A chunk cache in IndexedDB: chunks of two contents under `[contentId, index]` keys. Every frame
 * of the page opens its own instance of the same database, so each one's writes show up in the
 * other's `changes()`.
 */
export function IndexedDbDemo({ frame }: { frame: string }) {
	const lab = useConstant(() => new ChunkLab());
	const listing = useObservable(lab.listing$, null);
	const log = useObservable(lab.log$, []);
	const result = useObservable(lab.results$, null);
	const outdated = useObservable(lab.outdated$, false);
	const act = lab.actions.next.bind(lab.actions);

	return (
		<>
			<div className="lab-row lab-between lab-header">
				<strong>{frame ? `Frame ${frame}` : 'Lab frame'}</strong>
				<span className="lab-muted">
					<code>new IndexedDb('{ChunkDb.dbName}')</code> · version {lab.db.version}
				</span>
				<span className={outdated ? 'lab-status lab-status-bad' : 'lab-status lab-status-good'}>{outdated ? 'outdated' : 'open'}</span>
			</div>

			{outdated && (
				<div className="lab-notice" role="alert">
					<p>
						<code>db.outdated</code> resolved: a newer version opened the database, so this instance closed it. Its calls now reject
						with <code>IndexedDbOutdatedError</code>, and reloading would too: this code knows only version {lab.db.version}.
					</p>
					<button type="button" className="lab-button" onClick={ChunkDb.deleteAndReload}>Delete the database and reload</button>
				</div>
			)}

			<div className="lab-row lab-actions">
				{ChunkDb.contents.map((contentId) => (
					<div key={contentId} className="lab-row">
						<code>{contentId}</code>
						<button type="button" className="lab-button" onClick={() => act({ kind: 'put', contentId })}>put</button>
						<button type="button" className="lab-button" onClick={() => act({ kind: 'putAll', contentId })}>putAll ×4</button>
						<button type="button" className="lab-button lab-button-quiet" onClick={() => act({ kind: 'deletePrefix', contentId })}>delete(prefix)</button>
					</div>
				))}
				<button type="button" className="lab-button lab-button-quiet" onClick={() => act({ kind: 'clear' })}>clear()</button>
			</div>

			{result && <p className={result.ok ? 'lab-result' : 'lab-result lab-error'}>{result.text}</p>}

			<div className="lab-grid">
				<ChunkList listing={listing} onAction={act} onBatchSize={(size) => lab.batchSize.next(size)} />
				<ChangeLog log={log} />
			</div>

			<div className="lab-row lab-footer">
				<button type="button" className="lab-button lab-button-quiet" onClick={() => act({ kind: 'newer' })} disabled={outdated}>
					Open version {lab.db.version + 1}, as a newer release would
				</button>
				<span className="lab-muted">Both frames' instances close, and their <code>outdated</code> resolves.</span>
			</div>
		</>
	);
}
