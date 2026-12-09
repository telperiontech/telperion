import { untilLast } from '@telperion/rx-utils/operators/until-last';
import { defineScenario } from '../../define';

export const lastMessage = defineScenario({
	id: 'last-message',
	title: 'The last value is emitted, then the output completes',
	description: 'Values pass until one is the last: it is emitted too, and the source is unsubscribed right after it.',
	inputs: { source: { marbles: '-a--b--L--c--|' } },
	operator: () => "untilLast(v => v === 'L')",
	code: () => `import { untilLast } from '@telperion/rx-utils/operators';

events$.pipe(untilLast(event => event.type === 'removed'));`,
	run: ({ source }) => source.pipe(untilLast(value => value === 'L')),
	expected: [{ marbles: '-a--b--(L|)' }],
	expectedSubscriptions: { source: ['^------!'] },
});

export default [lastMessage];
