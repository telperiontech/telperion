import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { concatMap, firstValueFrom, ignoreElements, merge, take, timer, toArray } from 'rxjs';

import { watchFiles } from './watch-files';

/** `watchFiles` with the real glob-watcher; `watch-files.spec.ts` covers its timing */
describe('watchFiles on the file system', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'watch-files-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('should run the handler for the files that match the globs', async () => {
    // Written until the watcher has reported twice: how long it takes to be ready and to report is up to the machine
    const writes = timer(0, 200).pipe(
      concatMap(async count => {
        await writeFile(join(dir, 'ignored.md'), `${count}`);
        await writeFile(join(dir, 'a.txt'), `${count}`);
      }),
      ignoreElements(),
    );
    const handled = merge(watchFiles(['*.txt'], path => [path], { cwd: dir, debounce: 20 }), writes).pipe(take(2), toArray());

    await expect(firstValueFrom(handled)).resolves.toEqual([join(dir, 'a.txt'), join(dir, 'a.txt')]);
  });
});
