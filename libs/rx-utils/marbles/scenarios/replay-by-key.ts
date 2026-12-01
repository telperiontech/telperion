import { map, type Observable } from 'rxjs';
import { replayByKey } from '@telperion/rx-utils/replay-by-key';
import { defineScenario } from '../define';

const message = (from: string, text: string) => ({ from, text });
const label = (value: unknown) => {
	const { from, text } = value as ReturnType<typeof message>;

	return `${from}: ${text}`;
};

/** Connects the buffers when the scenario starts, and subscribes to one key */
function ofKey(source: Observable<ReturnType<typeof message>>, removals: Observable<string> | undefined, bufferSize: number, key: string): Observable<string> {
	const buffers = replayByKey(source, { key: ({ from }) => from, bufferSize, removals });

	buffers.connect();

	return buffers.of(key).pipe(map(({ text }) => text));
}

export const lateConsumer = defineScenario({
	id: 'late-consumer',
	title: 'A consumer that comes late',
	description:
		'Values are kept per key from the moment the buffers are connected. A late subscriber of `ada` first gets the latest `bufferSize` values of `ada`, then the new ones.',
	inputs: {
		source: {
			marbles: '-a-b-c------d-|',
			values: { a: message('ada', '1'), b: message('alan', '1'), c: message('ada', '2'), d: message('ada', '3') },
			format: label,
		},
	},
	subscribers: [{ label: "of('ada')", marbles: '------^' }],
	args: {
		bufferSize: { default: 2, control: { type: 'range', min: 1, max: 3 }, description: 'Values kept per key' },
	},
	operator: ({ bufferSize }) => `replayByKey(source$, { key, bufferSize: ${bufferSize} })`,
	code: ({ bufferSize }) => `import { replayByKey } from '@telperion/rx-utils/replay-by-key';

const buffers = replayByKey(source$, { key: message => message.from, bufferSize: ${bufferSize} });

buffers.connect();
buffers.of('ada').subscribe(consume);`,
	run: ({ source }, { bufferSize }) => ofKey(source, undefined, bufferSize, 'ada'),
	expected: [{ marbles: '------(xy)--z-|', values: { x: '1', y: '2', z: '3' } }],
});

export const removal = defineScenario({
	id: 'removal',
	title: 'Removing a key',
	description: 'A removal completes the key’s buffer for its subscribers and drops it; a later value of the key starts a new buffer.',
	inputs: {
		source: { marbles: '-a-----b---', values: { a: message('ada', '1'), b: message('ada', '2') }, format: label },
		removals: { marbles: '----x------', values: { x: 'ada' } },
	},
	operator: () => 'replayByKey(source$, { key, bufferSize, removals })',
	code: () => `import { replayByKey } from '@telperion/rx-utils/replay-by-key';

const buffers = replayByKey(source$, { key: message => message.from, bufferSize: 64, removals: left$ });`,
	run: ({ source, removals }) => ofKey(source, removals, 64, 'ada'),
	expected: [{ marbles: '-a--|', values: { a: '1' } }],
});

export default [lateConsumer, removal];
