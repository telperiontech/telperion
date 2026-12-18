import { firstValueFrom, lastValueFrom, toArray } from 'rxjs';

import { interrupted } from './interrupted';

// The tests emit signals no test runner listens for: emitting SIGINT or SIGTERM could reach the runner's own handlers
describe('interrupted', () => {
  it('should listen for SIGINT and SIGTERM by default, only while subscribed', () => {
    const counts = (): number[] => [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')];
    const before = counts();
    const subscription = interrupted().subscribe();

    expect(counts()).toEqual(before.map(count => count + 1));
    subscription.unsubscribe();
    expect(counts()).toEqual(before);
  });

  it('should emit the first signal once and complete', async () => {
    const signals = lastValueFrom(interrupted(['SIGHUP', 'SIGUSR2']).pipe(toArray()));

    process.emit('SIGUSR2');
    process.emit('SIGHUP');

    await expect(signals).resolves.toEqual(['SIGUSR2']);
  });

  it('should stop listening once it emitted', async () => {
    const before = process.listenerCount('SIGHUP');
    const signal = firstValueFrom(interrupted(['SIGHUP']));

    process.emit('SIGHUP');

    await expect(signal).resolves.toBe('SIGHUP');
    expect(process.listenerCount('SIGHUP')).toBe(before);
  });
});
