import type { ActionStrategy } from '@telperion/app-kit/action';

/** One call of one action: when it was made, when its run started and when it was over (milliseconds) */
export interface Track {
	readonly strategy: ActionStrategy;
	readonly id: number;
	readonly calledAt: number;
	/** Missing when the call never ran itself: it waits, was dropped or shares the run of another one */
	readonly startedAt?: number;
	readonly endedAt?: number;
	/** The call whose run answered this one, or `null` when it was dropped */
	readonly answeredBy?: number | null;
}

/** Where a call is now, as its row shows it */
export interface TrackStatus {
	readonly kind: 'waiting' | 'running' | 'done' | 'shared' | 'stopped' | 'dropped';
	readonly label: string;
}

export class Tracks {
	static isOpen({ endedAt }: Track): boolean {
		return endedAt === undefined;
	}

	/** `number` words the id of another call */
	static status({ id, startedAt, endedAt, answeredBy }: Track, number: (id: number) => number): TrackStatus {
		const ran = startedAt !== undefined;

		if (endedAt === undefined) return ran ? { kind: 'running', label: 'running' } : { kind: 'waiting', label: 'waiting' };

		if (answeredBy === null || answeredBy === undefined) return ran ? { kind: 'stopped', label: 'stopped' } : { kind: 'dropped', label: 'never ran' };

		return answeredBy === id ? { kind: 'done', label: 'done' } : { kind: 'shared', label: `answer of ${number(answeredBy)}` };
	}
}
