import { map } from 'rxjs';
import { collectByKey } from '@telperion/rx-utils/operators/collect-by-key';
import { defineScenario } from '../../define';

interface Person {
	id: string;
	name: string;
}

const ada: Person = { id: 'ada', name: 'Ada' };
const alan: Person = { id: 'alan', name: 'Alan' };
const grace: Person = { id: 'grace', name: 'Grace' };
const adaRenamed: Person = { id: 'ada', name: 'Ada L.' };

const names = (value: unknown) => (value as Person[]).map(({ name }) => name).join(', ');

export const snapshotsAndChanges = defineScenario({
	id: 'snapshots-and-changes',
	title: 'Snapshots and changes',
	description:
		'Each snapshot resets the collection; `upserts` add or replace a value by its key and `removals` drop a key. Every change emits a new `Map`.',
	inputs: {
		snapshots: { marbles: '-s--------t----', values: { s: [ada], t: [grace] }, format: value => `[${names(value)}]` },
		upserts: { marbles: '---u--v-----w--', values: { u: alan, v: adaRenamed, w: alan }, format: value => (value as Person).name },
		removals: { marbles: '-----r---------', values: { r: 'alan' } },
	},
	operator: () => 'collectByKey({ key, upserts, removals })',
	code: () => `import { collectByKey } from '@telperion/rx-utils/operators';

snapshot$.pipe(
  collectByKey({ key: person => person.id, upserts: joined$, removals: left$ }),
);`,
	run: ({ snapshots, upserts, removals }) =>
		snapshots.pipe(
			collectByKey<Person, string>({ key: person => person.id, upserts, removals }),
			map(collection => [...collection.values()].map(({ name }) => name).join(', ')),
		),
	expected: [
		{
			marbles: '-a-b-cd---e-f--',
			values: { a: 'Ada', b: 'Ada, Alan', c: 'Ada', d: 'Ada L.', e: 'Grace', f: 'Grace, Alan' },
		},
	],
	expectedSubscriptions: { upserts: ['-^--------!', '----------^'] },
});

export default [snapshotsAndChanges];
