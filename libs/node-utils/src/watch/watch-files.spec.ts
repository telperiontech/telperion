import { EventEmitter } from 'node:events';
import { resolve } from 'node:path';

import * as globWatcher from 'glob-watcher';
import { ignoreElements, map, merge, type Observable, type ObservableInput, of, startWith, tap, timer } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { watchFiles, type WatchFilesOptions } from './watch-files';

jest.mock('glob-watcher', () => jest.fn());

/**
 * The timing of `watchFiles` on a virtual clock, with a watcher whose events the test sends: with real files, a busy
 * machine can report one burst further apart than any debounce. `watch-files.file-system.spec.ts` covers the real watcher
 */
describe('watchFiles', () => {
  const cwd = resolve('project');
  const watch = globWatcher as unknown as jest.Mock;
  /** The watcher's events in a marble diagram: the letter names the event and the file */
  const events = {
    a: { event: 'add', file: 'a.txt' },
    c: { event: 'change', file: 'a.txt' },
    o: { event: 'add', file: 'other.txt' },
    u: { event: 'unlink', file: 'a.txt' },
  };
  const paths = { a: resolve(cwd, 'a.txt'), o: resolve(cwd, 'other.txt') };
  let watcher: EventEmitter & { close: jest.Mock };

  beforeEach(() => {
    watcher = Object.assign(new EventEmitter(), { close: jest.fn() });
    watch.mockReset().mockReturnValue(watcher);
  });

  /** Watches while the watcher sends the events of `changes`, and expects the values of the runs as `expected` */
  const expectRuns = <T>(changes: string, handle: (path: string) => ObservableInput<T>, options: WatchFilesOptions, expected: string, values?: Record<string, T>) =>
    new TestScheduler((actual, wanted) => expect(actual).toEqual(wanted)).run(({ cold, expectObservable }) => {
      const sent = cold(changes, events).pipe(
        tap(({ event, file }) => watcher.emit(event, file)),
        ignoreElements(),
      );

      expectObservable<T>(merge(watchFiles(['*.txt'], handle, { cwd, ...options }), sent as Observable<never>), '^ 1999ms !').toBe(expected, values);
    });

  it('should run the handler with the absolute path of an added or changed file, not of a removed one', () => {
    expectRuns('a 99ms c 99ms u', path => of(path), { debounce: 20 }, '20ms a 99ms a', paths);
  });

  it('should fold a burst of changes of one file into one run, once it has been unchanged for the debounce', () => {
    expectRuns('a 99ms c 148ms c', path => of(path), { debounce: 150 }, '399ms a', paths);
  });

  it('should run again for a change that comes after the debounce', () => {
    expectRuns('a 199ms c', path => of(path), { debounce: 150 }, '150ms a 199ms a', paths);
  });

  it('should wait 100 ms by default', () => {
    expectRuns('a', path => of(path), {}, '100ms a', paths);
  });

  it('should handle the changes of one file one at a time, in order', () => {
    const handle = () => timer(200).pipe(map(() => 'end'), startWith('start'));

    expectRuns('a 99ms c', handle, { debounce: 20 }, '20ms s 199ms (es) 196ms e', { s: 'start', e: 'end' });
  });

  it('should handle different files at the same time', () => {
    const handle = (path: string) => timer(200).pipe(map(() => path));

    expectRuns('a 49ms o', handle, { debounce: 20 }, '220ms a 49ms o', paths);
  });

  it('should watch the globs with forward slashes from subscription to unsubscription', () => {
    const files = watchFiles(['src\\*.txt'], path => of(path), { cwd });

    expect(watch).not.toHaveBeenCalled();

    const subscription = files.subscribe();

    expect(watch).toHaveBeenCalledWith(['src/*.txt'], { cwd });
    expect(watcher.close).not.toHaveBeenCalled();

    subscription.unsubscribe();

    expect(watcher.close).toHaveBeenCalledTimes(1);
  });
});
