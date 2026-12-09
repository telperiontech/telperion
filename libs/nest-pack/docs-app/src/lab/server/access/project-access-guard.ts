import { createAccessGuard } from '@telperion/nest-pack/access';
import { AuthGuard } from './auth-guard';
import { ProjectMembers, type ProjectAccess, type ProjectPermission } from './project-members';

/** The guide's access guard: the caller's membership of `:projectId`, then the route's permission */
export const ProjectAccessGuard = createAccessGuard({
	param: 'projectId',
	validate: (projectId) => /^[a-z]+$/.test(projectId),
	inject: [ProjectMembers],
	resolve: (projectId, request: object, members) => members.of(AuthGuard.userOf(request)?.sub, projectId),
	allows: (access: ProjectAccess, permission: ProjectPermission) => access.permissions.has(permission),
	notFound: 'Project not found',
	forbidden: 'Missing project permission',
});
