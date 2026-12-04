import { uniqueId } from '@telperion/js-utils/unique-id';

/** Which end of the event stream a record was made at: the lab's `SseClient`, or the Service Worker answering it */
export type LabSide = 'client' | 'server';

/**
 * - client: `run` and `stopped` (the demo's buttons), then what `connect()` emitted: `open`, `event`,
 *   `reconnecting`, and how the stream ended (`error`, `complete`)
 * - server: a `request` arrived, was `refused` or answered with `bytes`, and its body `closed` (the server
 *   ended it), `broke` (a network error) or was `aborted` by the client
 */
export type LabRecordKind =
	| 'run'
	| 'open'
	| 'event'
	| 'reconnecting'
	| 'error'
	| 'complete'
	| 'stopped'
	| 'request'
	| 'refused'
	| 'bytes'
	| 'closed'
	| 'broke'
	| 'aborted';

/** One line of a live demo's timeline */
export interface LabRecord {
	/** Unique across the realms of the lab */
	id: string;
	/** Epoch milliseconds (`performance.timeOrigin + performance.now()`), comparable across realms */
	at: number;
	side: LabSide;
	kind: LabRecordKind;
	/** Short headline, e.g. the event type or the status */
	label: string;
	/** Printable details: data, headers, raw bytes */
	detail?: string;
}

/** Builds the records of one realm */
export class LabRecords {
	static create(side: LabSide, kind: LabRecordKind, label: string, detail?: string): LabRecord {
		return { id: uniqueId(`${side}-record`), at: performance.timeOrigin + performance.now(), side, kind, label, detail };
	}
}
