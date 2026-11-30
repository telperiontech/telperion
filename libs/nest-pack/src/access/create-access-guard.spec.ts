import { Controller, Get, type INestApplication, Injectable, Post, Req } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createAccessGuard } from './create-access-guard';

type Permission = 'project.view' | 'items.edit' | 'project.delete';

interface ProjectAccess {
  owner: boolean;
  permissions: ReadonlySet<Permission>;
}

interface UserRequest {
  params: Record<string, string>;
  headers: Record<string, string | string[] | undefined>;
}

const PROJECT = '0b6c5e0e-5c43-4b8e-9b38-1f0f6a8f3c1d';
const OTHER = '8f2d7a40-1c1e-4c55-a5c0-3b7d58f4c2e1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Looks up accesses by user and project, and counts the lookups
 */
@Injectable()
class ProjectAccessService {
  readonly lookups: string[] = [];

  readonly #accesses = new Map<string, ProjectAccess>([
    [`ada:${PROJECT}`, { owner: true, permissions: new Set(['project.view', 'items.edit', 'project.delete']) }],
    [`bob:${PROJECT}`, { owner: false, permissions: new Set(['project.view']) }],
  ]);

  of(user: string, projectId: string): Promise<ProjectAccess | null> {
    this.lookups.push(projectId);

    return Promise.resolve(this.#accesses.get(`${user}:${projectId}`) ?? null);
  }
}

const ProjectAccessGuard = createAccessGuard({
  param: 'projectId',
  validate: value => UUID.test(value),
  inject: [ProjectAccessService, 'GREETING'],
  resolve: (projectId, request: UserRequest, access, greeting) =>
    typeof request.headers['x-user'] === 'string' && greeting === 'hello' ? access.of(request.headers['x-user'], projectId) : null,
  allows: (access, permission: Permission) => access.permissions.has(permission),
  notFound: 'Project not found',
  forbidden: 'Missing project permission',
});

/**
 * Organization guard in the subclass style, with a set of permissions as the access
 */
@Injectable()
class OrgAccessGuard extends createAccessGuard({
  param: 'orgId',
  resolve: (orgId: string) => (orgId === 'acme' ? new Set(['members.read']) : null),
  allows: (held, permission: 'members.read' | 'members.invite') => held.has(permission),
}) {}

@Controller('projects/:projectId')
@ProjectAccessGuard.require('project.view')
class ProjectsController {
  @Get()
  view(@ProjectAccessGuard.access() access: ProjectAccess) {
    return { owner: access.owner };
  }

  @Post('items')
  @ProjectAccessGuard.require('items.edit')
  createItem(@Req() request: object) {
    return { canEdit: ProjectAccessGuard.accessOf(request)?.permissions.has('items.edit') };
  }

  @Post('delete')
  @ProjectAccessGuard.require('project.view', 'project.delete')
  remove() {
    return { deleted: true };
  }
}

@Controller('orgs/:orgId')
class OrgsController {
  @Get('members')
  @OrgAccessGuard.require('members.read')
  members(@OrgAccessGuard.access() held: Set<string>) {
    return [...held];
  }

  @Post('members')
  @OrgAccessGuard.require('members.read', 'members.invite')
  invite() {
    return {};
  }

  @Get('open')
  open(@OrgAccessGuard.access() held: Set<string>) {
    return [...held];
  }
}

@Controller('plain')
class PlainController {
  @Get()
  @ProjectAccessGuard.require()
  withoutParam() {
    return {};
  }
}

describe('createAccessGuard', () => {
  let app: INestApplication;
  let service: ProjectAccessService;
  let base: string;

  function call(method: 'GET' | 'POST', path: string, user?: string) {
    return fetch(`${base}${path}`, { method, headers: user ? { 'x-user': user } : {} }).then(async response => ({
      status: response.status,
      body: (await response.json()) as unknown,
    }));
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProjectsController, OrgsController, PlainController],
      providers: [ProjectAccessService, { provide: 'GREETING', useValue: 'hello' }],
    }).compile();

    app = module.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    service = app.get(ProjectAccessService);
  });

  afterAll(() => app.close());

  beforeEach(() => {
    service.lookups.splice(0);
  });

  it('should let callers with the requirements through and hand the access to the handler', async () => {
    expect(await call('GET', `/projects/${PROJECT}`, 'ada')).toEqual({ status: 200, body: { owner: true } });
    expect(await call('GET', `/projects/${PROJECT}`, 'bob')).toEqual({ status: 200, body: { owner: false } });
  });

  it('should keep the access on the request', async () => {
    expect(await call('POST', `/projects/${PROJECT}/items`, 'ada')).toEqual({ status: 201, body: { canEdit: true } });
  });

  it('should answer 404 without access', async () => {
    expect(await call('GET', `/projects/${OTHER}`, 'ada')).toMatchObject({ status: 404, body: { message: 'Project not found' } });
    expect(await call('GET', `/projects/${PROJECT}`, 'eve')).toMatchObject({ status: 404 });
    expect(await call('GET', `/projects/${PROJECT}`)).toMatchObject({ status: 404 });
  });

  it('should answer 404 for malformed parameters without a lookup', async () => {
    expect(await call('GET', '/projects/not-a-uuid', 'ada')).toMatchObject({ status: 404, body: { message: 'Project not found' } });
    expect(service.lookups).toEqual([]);
  });

  it('should answer 404 on routes without the parameter', async () => {
    expect(await call('GET', '/plain', 'ada')).toMatchObject({ status: 404 });
  });

  it('should answer 403 when a requirement is missing', async () => {
    expect(await call('POST', `/projects/${PROJECT}/items`, 'bob')).toMatchObject({ status: 403, body: { message: 'Missing project permission' } });
    expect(await call('POST', `/projects/${PROJECT}/delete`, 'bob')).toMatchObject({ status: 403 });
    expect(await call('POST', `/projects/${PROJECT}/delete`, 'ada')).toEqual({ status: 201, body: { deleted: true } });
  });

  it('should work as a base class, with the default messages', async () => {
    expect(await call('GET', '/orgs/acme/members')).toEqual({ status: 200, body: ['members.read'] });
    expect(await call('POST', '/orgs/acme/members')).toMatchObject({ status: 403, body: { message: 'Forbidden' } });
    expect(await call('GET', '/orgs/other/members')).toMatchObject({ status: 404, body: { message: 'Not Found' } });
  });

  it('should fail when the access is read on a route without the guard', async () => {
    expect(await call('GET', '/orgs/acme/open')).toMatchObject({ status: 500 });
  });

  it('should return no access for requests the guard did not let through', () => {
    expect(ProjectAccessGuard.accessOf({})).toBeUndefined();
  });

  it('should type the requirements and the access', () => {
    expectTypeOf(ProjectAccessGuard.require).parameters.toEqualTypeOf<Permission[]>();
    expectTypeOf(ProjectAccessGuard.accessOf({})).toEqualTypeOf<ProjectAccess | undefined>();
    expectTypeOf(OrgAccessGuard.accessOf({})).toEqualTypeOf<Set<string> | undefined>();
  });
});
