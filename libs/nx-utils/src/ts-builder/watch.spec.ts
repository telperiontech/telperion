import { resolve } from 'node:path';

import { Subject, toArray, lastValueFrom, take } from 'rxjs';

import { buildTriggers, WATCH_DEBOUNCE_MS } from './watch';

const opts = {
  workspaceRoot: resolve('/ws'),
  projectRoot: 'libs/lib',
  outputPath: resolve('/ws/dist/libs/lib'),
};

describe('buildTriggers', () => {
  afterEach(() => jest.useRealTimers());

  it('triggers exactly once without watch mode', async () => {
    const changes = jest.fn();

    expect(await lastValueFrom(buildTriggers({ ...opts, watch: false }, changes).pipe(toArray()))).toHaveLength(1);
    expect(changes).not.toHaveBeenCalled();
  });

  it('triggers once at start, then once per burst of changes', async () => {
    jest.useFakeTimers();

    const changes = new Subject<string>();
    const triggers: unknown[] = [];
    const sub = buildTriggers({ ...opts, watch: true }, () => changes).subscribe((t) => triggers.push(t));

    expect(triggers).toHaveLength(1);

    changes.next('a.ts');
    changes.next('b.ts');
    jest.advanceTimersByTime(WATCH_DEBOUNCE_MS - 1);
    expect(triggers).toHaveLength(1);

    jest.advanceTimersByTime(1);
    expect(triggers).toHaveLength(2);

    changes.next('c.ts');
    jest.advanceTimersByTime(WATCH_DEBOUNCE_MS);
    expect(triggers).toHaveLength(3);

    sub.unsubscribe();
  });

  it('watches the project with the given options', async () => {
    const changes = jest.fn(() => new Subject<string>());

    await lastValueFrom(buildTriggers({ ...opts, watch: true }, changes).pipe(take(1)));

    expect(changes).toHaveBeenCalledWith(expect.objectContaining({ projectRoot: 'libs/lib' }));
  });
});
