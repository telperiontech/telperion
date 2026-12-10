import { Injectable } from '@nestjs/common';

/** An account of the lab's directory */
export interface LabAccount {
	email: string;
	emailVerified: boolean;
}

/** A session of the lab: whose it is, and when that user last entered a password */
export interface LabSession {
	account: LabAccount;
	authTime: Date;
}

/**
 * The demo app's sessions and config, standing in for an app's session store, account lookup and
 * `ConfigService`. Sign-in times are relative to each lookup, so the demo reads the same at any hour.
 */
@Injectable()
export class LabSessions {
	static readonly MAX_AGE = 15 * 60 * 1000;

	/** The admin allow-list, like an `ADMIN_EMAILS` setting */
	readonly admins: ReadonlySet<string> = new Set(['ada@example.com', 'bob@example.com']);

	/** Each session id: its account, and how many minutes ago its user signed in */
	private static readonly sessions: Readonly<Record<string, { account: LabAccount; minutesAgo: number }>> = {
		'ada-fresh': { account: { email: 'ada@example.com', emailVerified: true }, minutesAgo: 2 },
		'ada-stale': { account: { email: 'ada@example.com', emailVerified: true }, minutesAgo: 40 },
		'bob-unverified': { account: { email: 'bob@example.com', emailVerified: false }, minutesAgo: 1 },
		'eve-fresh': { account: { email: 'eve@example.com', emailVerified: true }, minutesAgo: 1 },
	};

	/** The session of an id, or `undefined` for an unknown or missing one */
	find(id: string | undefined): LabSession | undefined {
		const session = LabSessions.sessions[id ?? ''];

		return session && { account: session.account, authTime: new Date(Date.now() - session.minutesAgo * 60 * 1000) };
	}
}
