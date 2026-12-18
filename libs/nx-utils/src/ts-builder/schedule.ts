import { concurrencyLimit } from '@telperion/js-utils/promise/concurrency-limit';

import { HEAVY_TASK_KINDS, type FormatTask } from './plan';

/** Tasks that run together, at most `concurrency` at a time. */
interface Bucket {
  tasks: FormatTask[];
  concurrency: number;
}

/**
 * The JavaScript builds share one TypeScript emit and run in parallel up to `concurrency`. The
 * declaration builds start their own TypeScript program each (the biggest memory cost: running
 * them next to the rest overflows the Node heap on libraries with ~100 entries), so they run
 * one at a time, after the JavaScript builds.
 */
export function scheduleBuckets(tasks: FormatTask[], concurrency: number): Bucket[] {
  return [
    { tasks: tasks.filter((t) => !HEAVY_TASK_KINDS.has(t.kind)), concurrency },
    { tasks: tasks.filter((t) => HEAVY_TASK_KINDS.has(t.kind)), concurrency: 1 },
  ];
}

/** Run every task bucket by bucket; results come back in the order of `tasks`. */
export async function runScheduled<R>(
  tasks: FormatTask[],
  concurrency: number,
  run: (task: FormatTask) => Promise<R>,
): Promise<R[]> {
  const results = await scheduleBuckets(tasks, concurrency).reduce<Promise<Map<FormatTask, R>>>(
    async (done, bucket) => {
      const previous = await done;
      const limit = concurrencyLimit(bucket.concurrency);
      const settled = await Promise.all(bucket.tasks.map((task) => limit(async () => [task, await run(task)] as const)));

      return new Map([...previous, ...settled]);
    },
    Promise.resolve(new Map()),
  );

  return tasks.map((task) => results.get(task) as R);
}
