import { holdTrue } from '@telperion/rx-utils/operators/hold-true';
import { defineScenario } from '../../define';

const holdTime = {
	default: 4,
	control: { type: 'range', min: 1, max: 8 },
	description: 'Frames a false must last before it passes',
} as const;
const flags = { t: true, f: false };
const code = ({ holdTime }: { holdTime: number }) => `import { holdTrue } from '@telperion/rx-utils/operators';

loud$.pipe(holdTrue(${holdTime}));`;

export const pauses = defineScenario({
	id: 'pauses',
	title: 'Short pauses do not end true',
	description: '`true` passes at once. A `false` passes only once it has lasted `holdTime`; a `true` before that cancels it.',
	inputs: { source: { marbles: '-f-t-f-t--f--------|', values: flags } },
	args: { holdTime },
	operator: ({ holdTime }) => `holdTrue(${holdTime})`,
	code,
	run: ({ source }, { holdTime }) => source.pipe(holdTrue(holdTime)),
	expected: [{ marbles: '-f-t----------f----|', values: flags }],
});

export const repeats = defineScenario({
	id: 'repeats',
	title: 'Only changes are emitted',
	description: 'Repeated values are dropped, and the first value passes at once, `true` or `false`.',
	inputs: { source: { marbles: '-t-t-t-f-f------|', values: flags } },
	args: { holdTime },
	operator: ({ holdTime }) => `holdTrue(${holdTime})`,
	code,
	run: ({ source }, { holdTime }) => source.pipe(holdTrue(holdTime)),
	expected: [{ marbles: '-t---------f----|', values: flags }],
});

export default [pauses, repeats];
