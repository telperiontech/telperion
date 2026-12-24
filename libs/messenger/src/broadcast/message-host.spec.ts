import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config, firstValueFrom, map, Observable, Subject, timer } from 'rxjs';

import { Listen } from '../listen.decorator';
import { Request } from '../request.decorator';
import { BroadcastMessageClient } from './message-client';
import { BroadcastMessageHost } from './message-host';

describe('BroadcastMessageHost', () => {
  const channelName = 'broadcast-message-host-spec';
  const onUnhandledError = vi.fn();

  beforeEach(() => {
    config.onUnhandledError = onUnhandledError;
  });

  afterEach(() => {
    config.onUnhandledError = null;
    onUnhandledError.mockReset();
  });

  class Client extends BroadcastMessageClient {
    @Request('answer')
    answer(): Observable<string> {
      return null!;
    }
  }

  class SlowHost extends BroadcastMessageHost {
    readonly asked$ = new Subject<void>();

    @Listen('answer')
    answer() {
      this.asked$.next();

      return timer(50).pipe(map(() => 'slow'));
    }
  }

  it('drops the answers that are still pending when it is terminated', async () => {
    const host = new SlowHost(channelName);
    const asked = firstValueFrom(host.asked$);
    const onAnswer = vi.fn();
    const request = new Client(channelName).answer().subscribe({ next: onAnswer, complete: onAnswer });

    await asked;
    host.terminate();
    await firstValueFrom(timer(100));
    request.unsubscribe();

    expect(onAnswer).not.toHaveBeenCalled();
    expect(onUnhandledError).not.toHaveBeenCalled();
  });
});
