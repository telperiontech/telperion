import { Injectable } from '@nestjs/common';

/** What a member may do in a project */
export type ProjectPermission = 'project.view' | 'project.delete';

/** A caller's access to one project */
export interface ProjectAccess {
	role: string;
	permissions: ReadonlySet<ProjectPermission>;
}

/** The demo's project memberships, standing in for a database */
@Injectable()
export class ProjectMembers {
	private static readonly roles: Readonly<Record<string, ProjectAccess>> = {
		owner: { role: 'owner', permissions: new Set(['project.view', 'project.delete']) },
		viewer: { role: 'viewer', permissions: new Set(['project.view']) },
	};

	/** Project id → user → role */
	private static readonly members: Readonly<Record<string, Readonly<Record<string, string>>>> = {
		apollo: { ada: 'owner', bob: 'viewer' },
	};

	/** The access of `user` to `projectId`, or `undefined` for a project that does not exist or that the user is not in */
	of(user: string | undefined, projectId: string): ProjectAccess | undefined {
		return ProjectMembers.roles[ProjectMembers.members[projectId]?.[user ?? ''] ?? ''];
	}
}
