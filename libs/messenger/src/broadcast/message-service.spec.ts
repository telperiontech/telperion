import { afterEach, describe, expect, it } from 'vitest';
import { firstValueFrom, Observable, of, toArray } from 'rxjs';

import { Listen } from '../listen.decorator';
import { Request } from '../request.decorator';
import { BroadcastMessageService } from './message-service';

describe('BroadcastMessageService', () => {
  const channelName = 'broadcast-message-service-spec';
  const services: BroadcastMessageService[] = [];

  afterEach(() => {
    services.splice(0).forEach(service => service.terminate());
  });

  class Pinger extends BroadcastMessageService {
    @Request('pong')
    pong(_value: string): Observable<string> {
      return null!;
    }

    @Listen('ping')
    ping(value: string) {
      return of(`ping:${value}`);
    }
  }

  class Ponger extends BroadcastMessageService {
    @Request('ping')
    ping(_value: string): Observable<string> {
      return null!;
    }

    @Listen('pong')
    pong(value: string) {
      return of(`pong:${value}`);
    }
  }

  it('sends requests and answers the requests of another service', async () => {
    const pinger = new Pinger(channelName);
    const ponger = new Ponger(channelName);

    services.push(pinger, ponger);

    expect(await firstValueFrom(ponger.ping('a').pipe(toArray()))).toEqual(['ping:a']);
    expect(await firstValueFrom(pinger.pong('b').pipe(toArray()))).toEqual(['pong:b']);
  });
});
