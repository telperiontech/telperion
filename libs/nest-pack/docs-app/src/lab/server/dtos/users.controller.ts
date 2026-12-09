import { Controller, Get, Query } from '@nestjs/common';
import { Page, PageQuery } from '@telperion/nest-pack/pagination';

/** A paged list, over a list in memory standing in for a database table */
@Controller('users')
export class UsersController {
	private static readonly names = ['ada', 'adele', 'alan', 'barbara', 'bob', 'claude', 'dennis', 'edsger', 'grace', 'ken', 'linus', 'margaret'];

	@Get()
	list(@Query() query: PageQuery): Page<string> {
		const matches = UsersController.names.filter((name) => name.includes(query.search ?? ''));
		const { skip, take } = PageQuery.skipTake(query);

		return Page.of(matches.slice(skip, skip + take), matches.length, query);
	}
}
