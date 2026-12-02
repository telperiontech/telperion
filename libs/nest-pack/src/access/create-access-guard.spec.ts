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

describe('createAccessGuard with an id', () => {
  type GroupPermission = 'group.view' | 'group.edit';

  interface HeaderRequest {
    params: Record<string, string>;
    headers: Record<string, string | string[] | undefined>;
  }

  /** Who holds which permissions in which group */
  const members: Record<string, Record<string, GroupPermission[]>> = {
    botc: { ada: ['group.view', 'group.edit'], bob: ['group.view'] },
    chess: { ada: ['group.view'] },
  };
  const lookups: string[] = [];
  const membersOf = (group: string, request: HeaderRequest) => {
    lookups.push(group);

    return typeof request.headers['x-user'] === 'string' ? members[group]?.[request.headers['x-user']] : undefined;
  };
  /** A service bound to one group */
  const BotcGuard = createAccessGuard({
    id: 'botc',
    resolve: (group, request: HeaderRequest) => membersOf(group, request),
    allows: (held, permission: GroupPermission) => held.includes(permission),
  });
  /** The group of a header, with slugs of lower-case letters */
  const HeaderGroupGuard = createAccessGuard({
    id: (request: HeaderRequest) => (typeof request.headers['x-group'] === 'string' ? request.headers['x-group'] : null),
    validate: value => /^[a-z]+$/.test(value),
    resolve: (group, request) => membersOf(group, request),
    allows: (held, permission: GroupPermission) => held.includes(permission),
    notFound: 'Group not found',
  });
  /** Group slugs are public: no access answers 403 */
  const PublicGroupGuard = createAccessGuard({
    param: 'group',
    noAccess: 'forbidden',
    resolve: (group, request: HeaderRequest) => membersOf(group, request),
    allows: (held, permission: GroupPermission) => held.includes(permission),
    forbidden: 'Not a member',
  });

  @Controller()
  class GroupsController {
    @Get('botc')
    @BotcGuard.require('group.view')
    botc(@BotcGuard.access() held: GroupPermission[]) {
      return held;
    }

    @Post('botc')
    @BotcGuard.require('group.edit')
    editBotc() {
      return {};
    }

    @Get('current')
    @HeaderGroupGuard.require('group.view')
    current(@HeaderGroupGuard.access() held: GroupPermission[]) {
      return held;
    }

    @Get('groups/:group')
    @PublicGroupGuard.require('group.view')
    group(@PublicGroupGuard.access() held: GroupPermission[]) {
      return held;
    }

    @Post('groups/:group')
    @PublicGroupGuard.require('group.edit')
    editGroup() {
      return {};
    }
  }

  let app: INestApplication;
  let base: string;

  function call(method: 'GET' | 'POST', path: string, headers: Record<string, string> = {}) {
    return fetch(`${base}${path}`, { method, headers }).then(async response => ({ status: response.status, body: (await response.json()) as unknown }));
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [GroupsController] }).compile();

    app = module.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    lookups.splice(0);
  });

  it('should resolve the access to a fixed id', async () => {
    expect(await call('GET', '/botc', { 'x-user': 'bob' })).toEqual({ status: 200, body: ['group.view'] });
    expect(await call('POST', '/botc', { 'x-user': 'bob' })).toMatchObject({ status: 403 });
    expect(await call('POST', '/botc', { 'x-user': 'ada' })).toMatchObject({ status: 201 });
    expect(await call('GET', '/botc', { 'x-user': 'eve' })).toMatchObject({ status: 404 });
    expect(lookups.every(group => group === 'botc')).toBe(true);
  });

  it('should resolve the access to a computed id', async () => {
    expect(await call('GET', '/current', { 'x-user': 'ada', 'x-group': 'chess' })).toEqual({ status: 200, body: ['group.view'] });
    expect(await call('GET', '/current', { 'x-user': 'bob', 'x-group': 'chess' })).toMatchObject({ status: 404, body: { message: 'Group not found' } });
  });

  it('should answer 404 without a lookup when the computed id is null', async () => {
    expect(await call('GET', '/current', { 'x-user': 'ada' })).toMatchObject({ status: 404, body: { message: 'Group not found' } });
    expect(lookups).toEqual([]);
  });

  it('should validate the computed id', async () => {
    expect(await call('GET', '/current', { 'x-user': 'ada', 'x-group': 'Chess!' })).toMatchObject({ status: 404, body: { message: 'Group not found' } });
    expect(lookups).toEqual([]);
  });

  it("should answer 403 without access with noAccess: 'forbidden'", async () => {
    expect(await call('GET', '/groups/botc', { 'x-user': 'eve' })).toMatchObject({ status: 403, body: { message: 'Not a member' } });
    expect(await call('GET', '/groups/unknown', { 'x-user': 'ada' })).toMatchObject({ status: 403, body: { message: 'Not a member' } });
    expect(await call('POST', '/groups/botc', { 'x-user': 'bob' })).toMatchObject({ status: 403 });
    expect(await call('GET', '/groups/botc', { 'x-user': 'bob' })).toEqual({ status: 200, body: ['group.view'] });
  });

  it('should require exactly one of param and id', () => {
    const allows = () => true;
    const resolve = () => true;

    // @ts-expect-error param and id exclude each other
    expect(() => createAccessGuard({ param: 'group', id: 'botc', resolve, allows })).toThrow(/exactly one/);
    // @ts-expect-error one of param and id is needed
    expect(() => createAccessGuard({ resolve, allows })).toThrow(/exactly one/);
  });

  it('should type the access and requirements of id guards', () => {
    expectTypeOf(BotcGuard.require).parameters.toEqualTypeOf<GroupPermission[]>();
    expectTypeOf(HeaderGroupGuard.accessOf({})).toEqualTypeOf<GroupPermission[] | undefined>();
  });
});
