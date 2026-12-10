import type { FetchDemoCopy } from '@osw/lab/page';

const compile = (body: unknown) => ({ method: 'POST' as const, path: 'compile', body });

export const SQL_COPY: FetchDemoCopy = {
	title: 'A predicate as a Postgres condition',
	code: `const predicates = new PgPredicates();

// POST compile: the request body is the predicate
const where = predicates.compile(await request.json(), { column: PgPredicates.jsonb('item.values') });

PgSql.sql\`SELECT id FROM item WHERE project_id = \${'apollo'} AND \${where}\`.statement(); // { text, values }`,
	cases: [
		{ label: 'One rule', detail: 'status eq done', request: compile({ field: 'status', op: 'eq', value: 'done' }) },
		{
			label: 'Groups',
			detail: 'any: a priority over 2, or tags not empty',
			request: compile({ any: [{ field: 'priority', op: 'gt', value: 2 }, { not: { field: 'tags', op: 'empty', value: true } }] }),
		},
		{ label: 'A list', detail: 'status in open, review', request: compile({ field: 'status', op: 'in', value: ['open', 'review'] }) },
		{ label: 'An operator it does not know', detail: 'regex is opt-in', request: compile({ field: 'title', op: 'regex', value: '^Launch' }) },
	],
};
