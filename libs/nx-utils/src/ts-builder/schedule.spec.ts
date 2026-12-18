import type { FormatTask, FormatTaskKind } from './plan';
import { runScheduled, scheduleBuckets } from './schedule';

const task = (kind: FormatTaskKind): FormatTask => ({ kind, label: kind });
const tick = () => new Promise((r) => setTimeout(r, 5));

describe('scheduleBuckets', () => {
  it('puts the declaration builds in a serial bucket after the rest', () => {
    const tasks = [task('dts'), task('esm-per-file'), task('dcts'), task('cjs-per-file')];

    expect(scheduleBuckets(tasks, 4).map((b) => [b.tasks.map((t) => t.kind), b.concurrency])).toEqual([
      [['esm-per-file', 'cjs-per-file'], 4],
      [['dts', 'dcts'], 1],
    ]);
  });
});

describe('runScheduled', () => {
  it('returns results in task order, whatever order they finish in', async () => {
    const tasks = [task('esm-per-file'), task('dts'), task('cjs-per-file')];
    const delays: Partial<Record<FormatTaskKind, number>> = { 'esm-per-file': 20, 'cjs-per-file': 1 };
    const results = await runScheduled(tasks, 2, async (t) => {
      await new Promise((r) => setTimeout(r, delays[t.kind] ?? 1));

      return t.kind;
    });

    expect(results).toEqual(['esm-per-file', 'dts', 'cjs-per-file']);
  });

  it('runs light tasks in parallel up to the limit, then heavy ones alone', async () => {
    const tasks = [task('esm-per-file'), task('esm-flat'), task('cjs-per-file'), task('dts'), task('dcts')];
    const running = new Set<FormatTaskKind>();
    const snapshots: FormatTaskKind[][] = [];

    await runScheduled(tasks, 2, async (t) => {
      running.add(t.kind);
      snapshots.push([...running]);
      await tick();
      running.delete(t.kind);
    });

    expect(Math.max(...snapshots.map((s) => s.length))).toBe(2);
    snapshots
      .filter((s) => s.some((kind) => kind === 'dts' || kind === 'dcts'))
      .forEach((s) => expect(s).toHaveLength(1));
  });

  it('fails when a task fails', async () => {
    await expect(
      runScheduled([task('esm-per-file')], 1, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});
