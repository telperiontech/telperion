import { alongside } from '@telperion/rx-utils/operators/alongside';
import { untilLast } from '@telperion/rx-utils/operators/until-last';
import { defineScenario } from '../../define';

export const session = defineScenario({
	id: 'session',
	title: 'The background stops with the session',
	description: 'The keep-alive `h` is merged into the session while it runs. The session ends after its last message `L`, which is still emitted, and the keep-alive is unsubscribed with it.',
	inputs: {
		messages: { marbles: '--a---b---L---c--|' },
		heartbeat: { marbles: '-h--h--h---h--h--h-' },
	},
	operator: () => "untilLast(m => m === 'L'), alongside(heartbeat$)",
	code: () => `import { alongside, untilLast } from '@telperion/rx-utils/operators';

messages$.pipe(
  untilLast(message => message.type === 'removed'),
  alongside(heartbeat$, renewLease$.pipe(ignoreElements())),
);`,
	run: ({ messages, heartbeat }) => messages.pipe(untilLast(message => message === 'L'), alongside(heartbeat)),
	expected: [{ marbles: '-ha-h-bh--(L|)' }],
	expectedSubscriptions: { messages: ['^---------!'], heartbeat: ['^---------!'] },
});

export const sourceError = defineScenario({
	id: 'source-error',
	title: 'An error ends both',
	description: 'An error of the session errors the output and unsubscribes the background.',
	inputs: {
		messages: { marbles: '--a----#' },
		heartbeat: { marbles: '-h--h---h--h' },
	},
	operator: () => 'alongside(heartbeat$)',
	run: ({ messages, heartbeat }) => messages.pipe(alongside(heartbeat)),
	expected: [{ marbles: '-ha-h--#' }],
	expectedSubscriptions: { messages: ['^------!'], heartbeat: ['^------!'] },
});

export default [session, sourceError];
