import type { DocsMember } from './types';

/** Anchor of a member, unique within its class: `member-get`, `member-static-Props`. Shared by the pages and the generator's links */
export const memberAnchor = (member: DocsMember) => `member-${member.static ? 'static-' : ''}${member.name}`;
