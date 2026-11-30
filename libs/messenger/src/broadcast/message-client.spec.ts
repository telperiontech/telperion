import { afterEach, describe, expect, it } from 'vitest';
import { firstValueFrom, map, Observable, of, timer, toArray } from 'rxjs';

import { Listen } from '../listen.decorator';
import { Request } from '../request.decorator';
import { BroadcastMessageClient } from './message-client';
import { BroadcastMessageHost } from './message-host';

describe('BroadcastMessageClient', () => {
  const channelName = 'broadcast-message-client-spec';
  const hosts: BroadcastMessageHost[] = [];

  afterEach(() => {
    hosts.splice(0).forEach(host => host.terminate());
  });

  class Client extends BroadcastMessageClient {
    @Request('answer')
    answer(): Observable<string> {
      return null!;
    }
  }

  class FastHost extends BroadcastMessageHost {
    @Listen('answer')
    answer() {
      return of('fast');
    }
  }

  class SlowHost extends BroadcastMessageHost {
    @Listen('answer')
    answer() {
      return timer(50).pipe(map(() => 'slow'));
    }
  }

  it('gets the answer of the first host that completes, then completes', async () => {
    hosts.push(new SlowHost(channelName), new FastHost(channelName));

    const client = new Client(channelName);

    expect(await firstValueFrom(client.answer().pipe(toArray()))).toEqual(['fast']);
  });
});
