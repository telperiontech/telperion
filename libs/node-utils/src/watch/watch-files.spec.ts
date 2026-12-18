import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { firstValueFrom, lastValueFrom, map, Subject, take, takeUntil, timer, toArray } from 'rxjs';

import { watchFiles } from './watch-files';

/** chokidar needs a moment to read the directory before it reports changes */
const settle = (ms = 300): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

describe('watchFiles', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'watch-files-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('should run the handler with the absolute path of an added or changed file that matches the globs', async () => {
    const handled = firstValueFrom(watchFiles(['*.txt'], path => [path], { cwd: dir, debounce: 20 }).pipe(take(2), toArray()));

    await settle();
    await writeFile(join(dir, 'ignored.md'), 'no');
    await writeFile(join(dir, 'a.txt'), 'one');
    await settle();
    await writeFile(join(dir, 'a.txt'), 'two');

    await expect(handled).resolves.toEqual([join(dir, 'a.txt'), join(dir, 'a.txt')]);
  });

  it('should fold a burst of changes of one file into one run', async () => {
    const stop = new Subject<void>();
    const runs = firstValueFrom(watchFiles(['*.txt'], path => [path], { cwd: dir, debounce: 150 }).pipe(takeUntil(stop), toArray()));

    await settle();
    await writeFile(join(dir, 'b.txt'), '1');
    await writeFile(join(dir, 'b.txt'), '2');
    await writeFile(join(dir, 'b.txt'), '3');
    await settle(600);
    stop.next();

    await expect(runs).resolves.toEqual([join(dir, 'b.txt')]);
  });

  it('should handle the changes of one file one at a time, in order', async () => {
    const events: string[] = [];
    const handle = () => {
      const run = events.filter(event => event.startsWith('start')).length;

      events.push(`start ${run}`);

      return timer(200).pipe(map(() => events.push(`end ${run}`)));
    };
    const done = lastValueFrom(watchFiles(['*.txt'], handle, { cwd: dir, debounce: 20 }).pipe(take(2)));

    await settle();
    await writeFile(join(dir, 'c.txt'), '1');
    await settle(100);
    await writeFile(join(dir, 'c.txt'), '2');
    await done;

    expect(events).toEqual(['start 0', 'end 0', 'start 1', 'end 1']);
  });
});
