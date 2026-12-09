import type { Member, MemberRole } from '../../demos';

/** The team the pager demo lists: scientists and engineers of the past, with made-up addresses */
export const MEMBERS: readonly Member[] = (
	[
		['Ada Lovelace', 'owner', ['Platform']],
		['Charles Babbage', 'editor', ['Platform']],
		['Grace Hopper', 'owner', ['Platform', 'Support']],
		['Alan Turing', 'editor', ['Research']],
		['Katherine Johnson', 'editor', ['Research']],
		['Margaret Hamilton', 'owner', ['Platform']],
		['Claude Shannon', 'viewer', ['Research']],
		['Hedy Lamarr', 'editor', ['Design', 'Research']],
		['John von Neumann', 'viewer', ['Research']],
		['Barbara Liskov', 'editor', ['Platform']],
		['Edsger Dijkstra', 'viewer', ['Platform']],
		['Frances Allen', 'editor', ['Platform']],
		['Donald Knuth', 'viewer', ['Support']],
		['Radia Perlman', 'editor', ['Platform', 'Support']],
		['Tim Berners-Lee', 'viewer', ['Design']],
		['Annie Easley', 'editor', ['Research']],
		['Dennis Ritchie', 'viewer', ['Platform']],
		['Joan Clarke', 'viewer', ['Research']],
		['Ken Thompson', 'viewer', ['Platform']],
		['Mary Somerville', 'editor', ['Design']],
		['Niklaus Wirth', 'viewer', ['Support']],
		['Evelyn Boyd Granville', 'editor', ['Research']],
		['Sophie Wilson', 'editor', ['Design', 'Platform']],
	] satisfies [string, MemberRole, string[]][]
).map(([name, role, teams], index) => ({
	id: index + 1,
	name,
	email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`,
	role,
	teams,
}));
