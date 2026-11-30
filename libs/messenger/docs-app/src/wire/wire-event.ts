/** Which end of a request an event was recorded at */
export type WireSide = 'client' | 'host';

/**
 * - `request`: a client called a `@Request` stub (the message is sent at that moment)
 * - `received`: a host's `@Listen` handler was called with a request
 * - `value`, `complete`, `error`: what the client got back, or what the handler produced
 */
export type WireKind = 'request' | 'received' | 'value' | 'complete' | 'error';

/** One step of a request, as recorded by `Wire` in the realm (window or worker) it happened in */
export interface WireEvent {
	/** Unique per event */
	id: string;
	/** Groups the events of one `@Request` call, or of one `@Listen` handler run */
	call: string;
	/** Epoch milliseconds (`performance.timeOrigin + performance.now()`), comparable across realms */
	at: number;
	side: WireSide;
	kind: WireKind;
	path: string;
	/** Printable summary of the body, value or error */
	data?: string;
}

/** The realms of the lab: the docs page in the shell, the lab frame, and the worker the lab starts */
export type WireRealm = 'page' | 'lab' | 'worker';

/** A {@link WireEvent} labelled with the realm it came from, once events of several realms are merged */
export interface RealmWireEvent extends WireEvent {
	realm: WireRealm;
}
