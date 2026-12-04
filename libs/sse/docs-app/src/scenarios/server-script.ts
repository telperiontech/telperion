import type { Observable } from 'rxjs';

/** One connection attempt, as the demo server sees it */
export interface ServerAttempt {
	method: string;
	/** The `Last-Event-ID` header, or `null` */
	lastEventId: string | null;
	/** The `Authorization` header, or `null` */
	authorization: string | null;
	/** The request body as text, `''` without one */
	body: string;
}

/**
 * How the server answers an attempt:
 * - `status`: refuses it with that status
 * - `body`: an event stream whose chunks are written as they come; when the Observable completes the server ends
 *   the connection, when it errors the connection breaks, and when it does neither it stays open
 */
export type ServerReply = { status: number; reason: string } | { body: Observable<string> };

export type ServerScript = (attempt: ServerAttempt) => ServerReply;
