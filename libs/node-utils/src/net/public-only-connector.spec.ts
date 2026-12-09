import { once } from 'node:events';
import { createServer, type AddressInfo, type Socket } from 'node:net';

import { Agent, buildConnector, fetch as undiciFetch, request } from 'undici';

import { NonPublicAddressError } from './non-public-address-error';
import { publicOnlyConnector } from './public-only-connector';

jest.mock('node:dns/promises', () => {
  const { isIP } = jest.requireActual<typeof import('node:net')>('node:net');
  // Answers by host; IP literals resolve to themselves, any other host fails with ENOTFOUND, so no spec reaches the network
  const answers: Readonly<Record<string, readonly string[]>> = {
    'idp.example.com': ['93.184.215.14'],
    'internal.example.com': ['127.0.0.1'],
    'rebind.example.com': ['93.184.215.14', '127.0.0.1'],
  };
  const addresses = (host: string) => (answers[host] ?? [host].filter(address => isIP(address) !== 0)).map(address => ({ address, family: isIP(address) }));

  return {
    lookup: jest.fn(async (host: string) =>
      [addresses(host)].find(list => list.length > 0) ?? Promise.reject(Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND' }))),
  };
});
jest.mock('undici', () => {
  const actual = jest.requireActual<typeof import('undici')>('undici');

  return { ...actual, buildConnector: jest.fn(actual.buildConnector) };
});

describe('publicOnlyConnector', () => {
  /** The connector undici would build, replaced by a fake that records its targets and connects nowhere */
  const fakeConnect = () => {
    const connect = jest.fn((_target: buildConnector.Options, callback: buildConnector.Callback) => callback(null, {} as Socket));
    jest.mocked(buildConnector).mockReturnValueOnce(connect);

    return connect;
  };
  const connectTo = (connector: buildConnector.connector, target: buildConnector.Options) =>
    new Promise<Parameters<buildConnector.Callback>>(resolve => connector(target, (...args) => resolve(args)));

  it('builds the undici connector with the options', () => {
    fakeConnect();
    publicOnlyConnector({ rejectUnauthorized: true, timeout: 5000 });

    expect(buildConnector).toHaveBeenLastCalledWith({ rejectUnauthorized: true, timeout: 5000 });
  });

  it('connects to the resolved address with the host name as TLS server name', async () => {
    const connect = fakeConnect();
    const target = { hostname: 'idp.example.com', host: 'idp.example.com', protocol: 'https:', port: '443' };
    const [error] = await connectTo(publicOnlyConnector(), target);

    expect(error).toBeNull();
    expect(connect).toHaveBeenCalledWith({ ...target, hostname: '93.184.215.14', servername: 'idp.example.com' }, expect.any(Function));
  });

  it('keeps a server name undici already chose', async () => {
    const connect = fakeConnect();

    await connectTo(publicOnlyConnector(), { hostname: 'idp.example.com', protocol: 'https:', port: '443', servername: 'sni.example.com' });

    expect(connect).toHaveBeenCalledWith(expect.objectContaining({ servername: 'sni.example.com' }), expect.any(Function));
  });

  it('sends no server name for IP literals', async () => {
    const connect = fakeConnect();

    await connectTo(publicOnlyConnector(), { hostname: '[2606:4700:4700::1111]', protocol: 'https:', port: '443' });

    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ hostname: '2606:4700:4700::1111', servername: undefined }),
      expect.any(Function),
    );
  });

  it.each(['internal.example.com', 'rebind.example.com', '127.0.0.1', 'missing.example.com'])(
    'fails the connection to %s without connecting',
    async (hostname) => {
      const connect = fakeConnect();
      const [error, socket] = await connectTo(publicOnlyConnector(), { hostname, protocol: 'http:', port: '80' });

      expect(error).toBeInstanceOf(NonPublicAddressError);
      expect(error).toMatchObject({ host: hostname });
      expect(socket).toBeNull();
      expect(connect).not.toHaveBeenCalled();
    },
  );

  describe('in an undici Agent', () => {
    const server = createServer(socket => socket.end('HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\nok'));
    const connections = jest.fn();
    const dispatcher = new Agent({ connect: publicOnlyConnector() });
    let port = 0;

    beforeAll(async () => {
      server.on('connection', connections).listen(0, '127.0.0.1');
      await once(server, 'listening');
      port = (server.address() as AddressInfo).port;
    });

    afterAll(async () => {
      await dispatcher.close();
      server.close();
    });

    it.each(['127.0.0.1', 'internal.example.com', '[::1]'])('refuses requests to %s before connecting', async (host) => {
      await expect(request(`http://${host}:${port}/`, { dispatcher })).rejects.toThrow(NonPublicAddressError);
      await expect(undiciFetch(`http://${host}:${port}/`, { dispatcher })).rejects.toMatchObject({ cause: expect.any(NonPublicAddressError) });
      await expect(fetch(`http://${host}:${port}/`, { dispatcher } as RequestInit)).rejects.toMatchObject({
        // Node's own fetch wraps the connector's error in an Error of its own
        cause: expect.objectContaining({ message: expect.stringContaining('NonPublicAddressError') }),
      });
      expect(connections).not.toHaveBeenCalled();
    });

    it('is the only way in: the same server answers without the connector', async () => {
      const plain = new Agent();
      const response = await request(`http://127.0.0.1:${port}/`, { dispatcher: plain });

      await expect(response.body.text()).resolves.toBe('ok');
      expect(connections).toHaveBeenCalledTimes(1);
      await plain.close();
    });
  });
});
