import { ApiReplies, type ApiRoutes } from '@osw/lab/server';
import type { Predicate } from '@telperion/js-utils/predicate';
import { PgPredicates } from '@telperion/node-utils/pg/pg-predicates';
import { PgSql } from '@telperion/node-utils/pg/pg-sql';

/** The Postgres guide's demo: the request body is a predicate, the answer the statement that filters `item` rows by it */
export class SqlDemo {
	static readonly #predicates = new PgPredicates();

	static readonly routes: ApiRoutes = {
		'POST compile': (request) =>
			request
				.json()
				.then((predicate: Predicate) => SqlDemo.#predicates.compile(predicate, { column: PgPredicates.jsonb('item.values') }))
				.then((where) => PgSql.sql`SELECT id FROM item WHERE project_id = ${'apollo'} AND ${where}`.statement())
				.then(
					(statement) => ApiReplies.json(200, statement),
					(error: Error) => ApiReplies.json(400, { error: error.name, message: error.message }),
				),
	};
}
