import { Controller, Get, Post } from '@nestjs/common';

import { createAccessGuard } from './create-access-guard';

type Permission = 'project.view' | 'items.edit' | 'project.delete';

const ProjectAccessGuard = createAccessGuard({
  param: 'projectId',
  resolve: () => new Set<Permission>(),
  allows: (held, permission: Permission) => held.has(permission),
});
const OrgAccessGuard = createAccessGuard({
  param: 'orgId',
  resolve: () => new Set<string>(),
  allows: (held, permission: 'members.read') => held.has(permission),
});

@Controller('projects/:projectId')
@ProjectAccessGuard.require('project.view')
class ProjectsController {
  @Get()
  view() {
    return {};
  }

  @Post('items')
  @ProjectAccessGuard.require('items.edit')
  createItem() {
    return {};
  }

  @Post('delete')
  @ProjectAccessGuard.require('project.view', 'project.delete')
  remove() {
    return {};
  }
}

@Controller('orgs/:orgId')
class OrgsController {
  @Get('members')
  @OrgAccessGuard.require('members.read')
  members() {
    return [];
  }

  @Get('open')
  open() {
    return [];
  }
}

describe('AccessGuard.requirementsOf', () => {
  it("should give the method's requirements in place of the controller's", () => {
    expect(ProjectAccessGuard.requirementsOf(ProjectsController.prototype.createItem, ProjectsController)).toEqual(['items.edit']);
    expect(ProjectAccessGuard.requirementsOf(ProjectsController.prototype.remove, ProjectsController)).toEqual(['project.view', 'project.delete']);
  });

  it("should give the controller's requirements when the method has none", () => {
    expect(ProjectAccessGuard.requirementsOf(ProjectsController.prototype.view, ProjectsController)).toEqual(['project.view']);
  });

  it('should give no requirements when neither the method nor the controller has any', () => {
    expect(OrgAccessGuard.requirementsOf(OrgsController.prototype.open, OrgsController)).toEqual([]);
  });

  it("should not see another guard's requirements", () => {
    expect(OrgAccessGuard.requirementsOf(ProjectsController.prototype.createItem, ProjectsController)).toEqual([]);
    expect(ProjectAccessGuard.requirementsOf(OrgsController.prototype.members, OrgsController)).toEqual([]);
    expect(OrgAccessGuard.requirementsOf(OrgsController.prototype.members, OrgsController)).toEqual(['members.read']);
  });

  it("should type the requirements by the guard's requirement type", () => {
    expectTypeOf(ProjectAccessGuard.requirementsOf).returns.toEqualTypeOf<readonly Permission[]>();
    expectTypeOf(OrgAccessGuard.requirementsOf).returns.toEqualTypeOf<readonly 'members.read'[]>();
  });
});
