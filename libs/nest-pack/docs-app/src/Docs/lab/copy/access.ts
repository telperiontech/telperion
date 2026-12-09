import type { DemoCopy } from '../demo-copy';

const tokenOf = (sub: string) => ({ claims: { sub }, ttl: 60 });

export const ACCESS_COPY: DemoCopy = {
	title: 'Roles of a project',
	code: `// apollo: ada is its owner (view, delete), bob a viewer (view); eve is no member
export const ProjectAccessGuard = createAccessGuard({
  param: 'projectId',
  validate: projectId => /^[a-z]+$/.test(projectId),
  inject: [ProjectMembers],
  resolve: (projectId, request: object, members) => members.of(AuthGuard.userOf(request)?.sub, projectId),
  allows: (access: ProjectAccess, permission: ProjectPermission) => access.permissions.has(permission),
  notFound: 'Project not found',
  forbidden: 'Missing project permission',
});

@Controller('projects/:projectId')
@ProjectAccessGuard.require('project.view')
export class ProjectsController {
  @Get()
  view(@Param('projectId') projectId: string, @ProjectAccessGuard.access() access: ProjectAccess) {
    return { project: projectId, role: access.role };
  }

  @Delete()
  @ProjectAccessGuard.require('project.delete')
  remove(@Param('projectId') projectId: string, @ProjectAccessGuard.access() access: ProjectAccess) {
    return { deleted: projectId, by: access.role };
  }
}

// AuthGuard: createJwtAuthGuard, the global APP_GUARD, so the caller is known first`,
	cases: [
		{ label: 'Owner views', detail: 'token of ada', request: { method: 'GET', path: 'projects/apollo', token: tokenOf('ada') } },
		{ label: 'Viewer views', detail: 'token of bob', request: { method: 'GET', path: 'projects/apollo', token: tokenOf('bob') } },
		{ label: 'Viewer deletes', detail: 'token of bob', request: { method: 'DELETE', path: 'projects/apollo', token: tokenOf('bob') } },
		{ label: 'Owner deletes', detail: 'token of ada', request: { method: 'DELETE', path: 'projects/apollo', token: tokenOf('ada') } },
		{ label: 'Not a member', detail: 'token of eve', request: { method: 'GET', path: 'projects/apollo', token: tokenOf('eve') } },
		{ label: 'Unknown project', detail: 'token of ada', request: { method: 'GET', path: 'projects/gemini', token: tokenOf('ada') } },
		{ label: 'Malformed id', detail: 'token of ada', request: { method: 'GET', path: 'projects/APOLLO-1', token: tokenOf('ada') } },
	],
};
