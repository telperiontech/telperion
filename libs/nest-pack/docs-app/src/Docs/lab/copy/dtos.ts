import type { DemoCopy } from '../demo-copy';

export const DTOS_COPY: DemoCopy = {
	title: 'Validation and a paged list',
	code: `@Module({
  controllers: [ProjectsController, UsersController],
  providers: [{ provide: APP_PIPE, useValue: new ValidationPipe({ transform: true }) }],
})
export class DtosDemo {}

export class CreateProjectDto {
  @Trim()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;
}

@Controller('projects')
export class ProjectsController {
  @Post()
  create(@Body() { name }: CreateProjectDto) {
    return { name };
  }
}

@Controller('users')
export class UsersController {
  @Get()
  list(@Query() query: PageQuery): Page<string> {
    const matches = names.filter(name => name.includes(query.search ?? '')); // 12 names in memory
    const { skip, take } = PageQuery.skipTake(query);

    return Page.of(matches.slice(skip, skip + take), matches.length, query);
  }
}`,
	cases: [
		{ label: 'A name with spaces around it', detail: `{ "name": "  Apollo  " }`, request: { method: 'POST', path: 'projects', body: { name: '  Apollo  ' } } },
		{ label: 'A blank name', detail: `{ "name": "   " }`, request: { method: 'POST', path: 'projects', body: { name: '   ' } } },
		{ label: 'No name', detail: '{}', request: { method: 'POST', path: 'projects', body: {} } },
		{ label: 'The first page', request: { method: 'GET', path: 'users' } },
		{ label: 'Page 2 of 5 each', request: { method: 'GET', path: 'users?page=2&pageSize=5' } },
		{ label: 'A search', request: { method: 'GET', path: 'users?search=ad' } },
		{ label: 'A page size over 100', request: { method: 'GET', path: 'users?pageSize=500' } },
	],
};
