import { once } from 'node:events';
import { type AddressInfo, createServer } from 'node:net';

import { freePort } from './free-port';

describe('freePort', () => {
  it.each(['127.0.0.1', undefined])('gives a port a server can listen on (host %s)', async host => {
    const port = await freePort();
    const server = createServer().listen({ port, host });
    await once(server, 'listening');

    expect((server.address() as AddressInfo).port).toBe(port);

    server.close();
    await once(server, 'close');
  });
});
