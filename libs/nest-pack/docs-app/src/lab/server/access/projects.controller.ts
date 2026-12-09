import { Controller, Delete, Get, Param } from '@nestjs/common';
import { ProjectAccessGuard } from './project-access-guard';
import type { ProjectAccess } from './project-members';

/** Routes about one project: viewing needs `project.view`, deleting `project.delete` */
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
