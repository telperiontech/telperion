/** A member of the demos' team, as the lab's API stores it */
export interface Member {
	id: number;
	name: string;
	email: string;
	role: MemberRole;
	teams: string[];
}

export type MemberRole = 'viewer' | 'editor' | 'owner';

/** What the invite form sends */
export type MemberInvite = Omit<Member, 'id'>;
