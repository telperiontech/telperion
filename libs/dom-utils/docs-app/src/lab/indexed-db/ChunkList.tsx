import { ChunkLab, type ChunkAction, type ChunkListing } from './chunk-lab';

interface ChunkListProps {
	listing: ChunkListing | null;
	onAction: (action: ChunkAction) => void;
	onBatchSize: (batchSize: number) => void;
}

/** The chunks as `for await (… of chunks.values({ batchSize }))` read them, each with the batch it came in */
export function ChunkList({ listing, onAction, onBatchSize }: ChunkListProps) {
	const chunks = listing?.chunks ?? [];
	const batchSize = listing?.batchSize ?? 0;
	const batches = Math.ceil(chunks.length / Math.max(batchSize, 1));

	return (
		<section className="lab-card" aria-label="Stored chunks">
			<div className="lab-row lab-between">
				<h3>for await (chunks.values(…))</h3>
				<label className="lab-choice">
					batchSize
					<select value={batchSize} onChange={(event) => onBatchSize(Number(event.target.value))} className="lab-select">
						{ChunkLab.batchSizes.map((size) => (
							<option key={size} value={size}>{size}</option>
						))}
					</select>
				</label>
			</div>
			{listing?.error && <p className="lab-error">{listing.error}</p>}
			{chunks.length ? (
				<ol className="lab-log lab-list">
					{chunks.map((chunk, position) => (
						<li key={`${chunk.contentId}-${chunk.index}`}>
							<span className="lab-batch" title="The batch, each read in a transaction of its own">#{Math.floor(position / batchSize) + 1}</span>
							<code>{ChunkLab.key([chunk.contentId, chunk.index])}</code>
							<span className="lab-muted">Blob · {ChunkLab.size([chunk])}</span>
							<button type="button" className="lab-link" onClick={() => onAction({ kind: 'delete', key: [chunk.contentId, chunk.index] })}>
								delete
							</button>
						</li>
					))}
				</ol>
			) : (
				!listing?.error && <p className="lab-muted">No chunks stored.</p>
			)}
			<p className="lab-muted">
				{chunks.length} chunks, {ChunkLab.size(chunks)}, read in {batches} {batches === 1 ? 'batch' : 'batches'}
			</p>
		</section>
	);
}
