import { exponentialMovingAverage } from '@telperion/rx-utils/operators/exponential-moving-average';
import { defineScenario } from '../../define';

const alpha = {
	default: 0.5,
	control: { type: 'range', min: 0.1, max: 1, step: 0.1 },
	description: 'Share of each new value in the average',
} as const;
const values = { a: 8, b: 8, c: 0, d: 0, e: 8 };
const format = (value: unknown) => String(Math.round((value as number) * 100) / 100);

export const smoothing = defineScenario({
	id: 'smoothing',
	title: 'Values pull the average towards them',
	description: 'Each value moves the average by `alpha` of its distance to it. Without a seed the first value is the first average.',
	inputs: { source: { marbles: '-a--b--c--d--e--|', values } },
	args: { alpha },
	operator: ({ alpha }) => `exponentialMovingAverage(${alpha})`,
	code: ({ alpha }) => `import { exponentialMovingAverage } from '@telperion/rx-utils/operators';

level$.pipe(exponentialMovingAverage(${alpha}));`,
	run: ({ source }, { alpha }) => source.pipe(exponentialMovingAverage(alpha)),
	expected: [{ marbles: '-a--b--c--d--e--|', values: { a: 8, b: 8, c: 4, d: 2, e: 5 } }],
	format,
});

export const seeded = defineScenario({
	id: 'seeded',
	title: 'A seed sets the starting average',
	description: 'With a seed, the average starts there: a level seeded with `0` rises from silence instead of jumping to the first value.',
	inputs: { source: { marbles: '-a--b--c--d--|', values } },
	args: { alpha },
	operator: ({ alpha }) => `exponentialMovingAverage(${alpha}, 0)`,
	code: ({ alpha }) => `import { exponentialMovingAverage } from '@telperion/rx-utils/operators';

level$.pipe(exponentialMovingAverage(${alpha}, 0));`,
	run: ({ source }, { alpha }) => source.pipe(exponentialMovingAverage(alpha, 0)),
	expected: [{ marbles: '-a--b--c--d--|', values: { a: 4, b: 6, c: 3, d: 1.5 } }],
	format,
});

export default [smoothing, seeded];
