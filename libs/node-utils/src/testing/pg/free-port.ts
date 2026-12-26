import { once } from 'node:events';
import { type AddressInfo, createServer } from 'node:net';

/**
 * A TCP port of this machine that nobody listens on right now, on IPv4 and IPv6: for a server that must be told its
 * port before it starts, or whose address others need first (e.g. an OpenID provider and its client that know each
 * other's URL).
 *
 * The port is free when it is found, not reserved: another process may take it before you listen on it. A server that
 * can listen on port `0` needs no free port.
 *
 * ```typescript
 * import { freePort } from '@telperion/node-utils/testing/pg';
 *
 * const port = await freePort();
 * const api = spawn('node', ['dist/main.js'], { env: { ...process.env, PORT: String(port) } });
 * ```
 *
 * @returns The port
 */
export async function freePort(): Promise<number> {
  // No host: every address of the machine, so the port is not taken on one of them
  const server = createServer().listen(0);
  await once(server, 'listening');

  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');

  return port;
}
