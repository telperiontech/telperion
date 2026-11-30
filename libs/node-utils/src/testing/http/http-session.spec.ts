import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { HttpSession } from './http-session';

const PAST = 'Thu, 01 Jan 1970 00:00:00 GMT';
const FUTURE = new Date(Date.now() + 3_600_000).toUTCString();
/**
 * Answers each path with its `Set-Cookie` headers, and echoes the request's cookies and body
 */
const ROUTES: Record<string, (request: IncomingMessage, response: ServerResponse) => void> = {
  '/set': (_, response) => response.setHeader('set-cookie', ['a=1; Path=/; HttpOnly', 'b=2; SameSite=Lax', `c=3; Expires=${FUTURE}`]).end(),
  '/clear-empty': (_, response) => response.setHeader('set-cookie', 'a=; Path=/').end(),
  '/clear-max-age': (_, response) => response.setHeader('set-cookie', 'b=x; Max-Age=0').end(),
  '/clear-expires': (_, response) => response.setHeader('set-cookie', `c=x; Expires=${PAST}`).end(),
  '/max-age-wins': (_, response) => response.setHeader('set-cookie', `d=4; Max-Age=60; Expires=${PAST}`).end(),
  '/value-with-equals': (_, response) => response.setHeader('set-cookie', 'token=abc==; Path=/').end(),
  '/malformed': (_, response) => response.setHeader('set-cookie', ['noequals', '=nameless']).end(),
  '/redirect': (_, response) => response.writeHead(302, { location: '/echo', 'set-cookie': 'r=1' }).end(),
  '/echo': (request, response) => {
    const body: Buffer[] = [];

    request.on('data', (chunk: Buffer) => body.push(chunk)).on('end', () =>
      response.setHeader('content-type', 'application/json').end(
        JSON.stringify({
          cookie: request.headers.cookie ?? null,
          contentType: request.headers['content-type'] ?? null,
          csrf: request.headers['x-csrf'] ?? null,
          body: Buffer.concat(body).toString(),
        }),
      ),
    );
  },
};

describe('HttpSession', () => {
  let server: Server;
  let base: string;
  let http: HttpSession;
  const echo = (url = `${base}/echo`, init?: RequestInit) => http.request(url, init).then(response => response.json() as Promise<Record<string, string | null>>);

  beforeAll(async () => {
    server = createServer((request, response) => (ROUTES[request.url ?? ''] ?? ((_, notFound: ServerResponse) => notFound.writeHead(404).end()))(request, response));
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise(resolve => server.close(resolve)));

  beforeEach(() => {
    http = new HttpSession();
  });

  it('should store cookies and send them back to the same host', async () => {
    await http.request(`${base}/set`);

    expect(await echo()).toMatchObject({ cookie: 'a=1; b=2; c=3' });
    expect(http.cookie(base, 'a')).toBe('1');
    expect(http.hasCookie(base, 'b')).toBe(true);
    expect(http.hasCookie(base, 'z')).toBe(false);
  });

  it('should keep cookies per host, port included', async () => {
    const port = (server.address() as AddressInfo).port;

    await http.request(`${base}/set`);

    expect(await echo(`http://localhost:${port}/echo`)).toMatchObject({ cookie: null });
    expect(http.hasCookie(`http://localhost:${port}`, 'a')).toBe(false);
  });

  it.each([
    ['an empty value', '/clear-empty', 'a'],
    ['Max-Age 0', '/clear-max-age', 'b'],
    ['an Expires in the past', '/clear-expires', 'c'],
  ])('should remove cookies cleared with %s', async (_, path, name) => {
    await http.request(`${base}/set`);
    await http.request(`${base}${path}`);

    expect(http.hasCookie(base, name)).toBe(false);
  });

  it('should prefer Max-Age over Expires', async () => {
    await http.request(`${base}/max-age-wins`);

    expect(http.cookie(base, 'd')).toBe('4');
  });

  it('should keep = in values', async () => {
    await http.request(`${base}/value-with-equals`);

    expect(http.cookie(base, 'token')).toBe('abc==');
  });

  it('should ignore Set-Cookie headers without a name', async () => {
    await http.request(`${base}/malformed`);

    expect(await echo()).toMatchObject({ cookie: null });
  });

  it('should not follow redirects, but store their cookies', async () => {
    const response = await http.request(`${base}/redirect`);

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/echo');
    expect(http.cookie(base, 'r')).toBe('1');
  });

  it('should replace a cookie header of the request and keep the other headers', async () => {
    await http.request(`${base}/set`);

    expect(await echo(`${base}/echo`, { headers: { cookie: 'forged=1', 'x-csrf': 't' } })).toMatchObject({ cookie: 'a=1; b=2; c=3', csrf: 't' });
  });

  it('should POST JSON', async () => {
    const response = await http.postJson(`${base}/echo`, { name: 'Ada' }, { 'x-csrf': 'token' });

    expect(await response.json()).toEqual({ cookie: null, contentType: 'application/json', csrf: 'token', body: '{"name":"Ada"}' });
  });
});
