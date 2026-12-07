import { uniqueId } from '@telperion/js-utils/unique-id';

/** One request the lab's API (its Service Worker) answered, as the demos' server log shows it */
export interface ApiRecord {
	id: string;
	/** Epoch milliseconds, comparable across the page and the Service Worker */
	at: number;
	method: string;
	/** Path and query, relative to the API root */
	path: string;
	status: number;
	/** What the server made of the request, e.g. why it refused it */
	note?: string;
}

export class ApiRecords {
	static create(record: Omit<ApiRecord, 'id' | 'at'>): ApiRecord {
		return { id: uniqueId('api-record'), at: performance.timeOrigin + performance.now(), ...record };
	}
}
