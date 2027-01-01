import { createSwiftRegistry } from './create-swift-registry';
import { MANIFEST, PUBLISH_TOKEN, SwiftFixture } from '../../testing/swift-registry/swift-fixture';
import { SwiftRegistryError } from './swift-registry-error';

const ARCHIVE = SwiftFixture.archive([{ path: 'sdk/Sources/Sdk.swift', content: 'public let answer = 42\n' }]);
const detailOf = ({ text }: { text: string }) => (JSON.parse(text) as { detail: string }).detail;

describe('createSwiftRegistry, reading', () => {
  let swift: SwiftFixture;

  beforeEach(async () => {
    swift = await SwiftFixture.start();
    await swift.publish('/acme/sdk/1.0.0', ARCHIVE, { description: 'The SDK', repositoryURLs: ['https://git.example.com/acme/sdk.git'] });
    await swift.publish('/acme/other/2.0.0', SwiftFixture.archive(), { repositoryURLs: ['https://git.example.com/acme/other', 'https://git.example.com/acme/all'] });
  });

  afterEach(() => swift.close());

  it('lists the releases of a package', async () => {
    await swift.publish('/acme/sdk/1.1.0-beta.1');

    const answer = await swift.get('/acme/sdk');

    expect(answer).toMatchObject({ status: 200, headers: { 'content-version': '1', 'cache-control': 'private, max-age=0' } });
    expect(answer.headers['content-type']).toMatch('application/json');
    expect(JSON.parse(answer.text)).toEqual({
      releases: { '1.0.0': { url: 'https://swift.example.com/acme/sdk/1.0.0' }, '1.1.0-beta.1': { url: 'https://swift.example.com/acme/sdk/1.1.0-beta.1' } },
    });
    expect((await swift.get('/acme/sdk.json')).text).toBe(answer.text);
  });

  it('describes a release', async () => {
    const answer = await swift.get('/acme/sdk/1.0.0');

    expect(JSON.parse(answer.text)).toEqual({
      id: 'acme.sdk',
      version: '1.0.0',
      resources: [{ name: 'source-archive', type: 'application/zip', checksum: SwiftFixture.sha256(ARCHIVE) }],
      metadata: { description: 'The SDK', repositoryURLs: ['https://git.example.com/acme/sdk.git'] },
      publishedAt: expect.stringMatching(/^20.*Z$/) as string,
    });
    expect((await swift.get('/acme/sdk/1.0.0.json')).text).toBe(answer.text);
  });

  it('serves the source archive and the manifest as they were published', async () => {
    const archive = await swift.get('/acme/sdk/1.0.0.zip');
    const manifest = await swift.get('/acme/sdk/1.0.0/Package.swift');

    expect(archive.body.equals(ARCHIVE)).toBe(true);
    expect(archive.headers).toMatchObject({
      'content-version': '1',
      'content-type': 'application/zip',
      'content-length': String(ARCHIVE.length),
      'content-disposition': 'attachment; filename="sdk-1.0.0.zip"',
      digest: `sha-256=${SwiftFixture.sha256(ARCHIVE, 'base64')}`,
    });
    expect(manifest.text).toBe(MANIFEST);
    expect(manifest.headers['content-type']).toMatch(/^text\/x-swift/);
    expect(manifest.headers).not.toHaveProperty('link');
  });

  it('serves the manifests of tools versions', async () => {
    const newer = '// swift-tools-version: 6.0\n// newer\n';
    await swift.publish('/acme/sdk/1.2.0', SwiftFixture.archive([{ path: 'sdk/Package@swift-6.swift', content: newer }, { path: 'sdk/Package@swift-5.8.1.swift', content: '//swift-tools-version:5.8.1' }]));

    const path = '/acme/sdk/1.2.0/Package.swift';
    const url = `https://swift.example.com${path}`;

    expect((await swift.get(path)).headers['link']).toBe(
      `<${url}?swift-version=5.8.1>; rel="alternate"; filename="Package@swift-5.8.1.swift"; swift-tools-version="5.8.1", ` +
        `<${url}?swift-version=6.0.0>; rel="alternate"; filename="Package@swift-6.swift"; swift-tools-version="6.0"`,
    );
    // `swift` asks with the version in full, whatever the name of the file
    await Promise.all(['6', '6.0', '6.0.0'].map(async version => expect((await swift.get(`${path}?swift-version=${version}`)).text).toBe(newer)));
    expect(await swift.get(`${path}?swift-version=6.0.0`)).toMatchObject({ status: 200, text: newer, headers: { 'content-disposition': 'attachment; filename="Package@swift-6.swift"' } });
    expect(await swift.get(`${path}?swift-version=4.2`)).toMatchObject({ status: 303, headers: { location: url } });
    expect((await swift.get(`${path}?swift-version=/../../x`)).headers['location']).toBe(url);
  });

  it('answers HEAD, conditional requests and ranges', async () => {
    const path = '/acme/sdk/1.0.0.zip';
    const { headers } = await swift.get(path);

    expect(await swift.call('HEAD', path, { token: 'token-a' })).toMatchObject({ status: 200, text: '', headers: { 'content-length': String(ARCHIVE.length) } });
    expect((await swift.get(path, { headers: { 'if-none-match': String(headers['etag']) } })).status).toBe(304);

    const part = await swift.get(path, { headers: { range: 'bytes=10-19' } });
    expect(part.status).toBe(206);
    expect(part.body.equals(ARCHIVE.subarray(10, 20))).toBe(true);
  });

  it('reads scopes and names in upper and lower case, and versions as they are', async () => {
    expect((await swift.get('/ACME/Sdk')).text).toBe((await swift.get('/acme/sdk')).text);
    await swift.publish('/Acme/SDK/2.0.0-RC.1');
    expect((await swift.get('/acme/sdk/2.0.0-RC.1')).status).toBe(200);
    expect((await swift.get('/acme/sdk/2.0.0-rc.1')).status).toBe(404);
    expect((await swift.publish('/acme/Sdk/1.0.0')).status).toBe(409);
  });

  it('finds packages by the URL of their repository', async () => {
    const find = (url: string, token = 'token-a') => swift.get(`/identifiers?url=${encodeURIComponent(url)}`, { token });

    await Promise.all(
      ['https://git.example.com/acme/sdk.git', 'https://git.example.com/acme/sdk', 'git@git.example.com:acme/sdk.git', 'ssh://git@git.example.com:22/Acme/SDK/'].map(async url =>
        expect(JSON.parse((await find(url)).text)).toEqual({ identifiers: ['acme.sdk'] }),
      ),
    );
    expect((await find('https://git.example.com/acme/none')).status).toBe(404);
    // A package a reader may not read looks like one that does not exist
    expect(await find('https://git.example.com/acme/other')).toMatchObject({ status: 404, text: (await find('https://git.example.com/acme/none')).text });
    expect((await find('https://git.example.com/acme/all', 'token-b')).status).toBe(200);
    expect((await swift.get('/identifiers')).status).toBe(400);
    expect((await find('nonsense')).status).toBe(400);
  });

  it('asks for credentials, in the same way for what exists and what does not', async () => {
    const answers = await Promise.all(['/acme/sdk', '/acme/none', '/', '/identifiers?url=x', '/%zz'].map(path => swift.get(path, { token: '' })));

    answers.forEach(answer => {
      expect(answer).toMatchObject({ status: 401, headers: { 'content-version': '1', 'content-type': 'application/problem+json', 'www-authenticate': 'Basic realm="acme"' } });
      expect(JSON.parse(answer.text)).toEqual({ status: 401, detail: createSwiftRegistry.UNAUTHORIZED.missing });
    });
  });

  it('signs in with a token, as a password or a bearer token', async () => {
    const login = (authorization: string, method = 'POST') => swift.call(method, '/login', { headers: { authorization } }).then(({ status }) => status);

    expect(await login('Bearer token-a')).toBe(200);
    expect(await login(`Basic ${Buffer.from('any:token-a').toString('base64')}`)).toBe(200);
    expect(await login(`Bearer ${PUBLISH_TOKEN}`)).toBe(200);
    expect(await login('Bearer token-a', 'GET')).toBe(404);
    expect((await swift.call('POST', '/acme/sdk', { token: 'token-a' })).status).toBe(404);
    expect(await login('Bearer guess')).toBe(401);
  });

  it('locks an IP out after too many failed tokens', async () => {
    const attempt = (token: string) => swift.call('POST', '/login', { token, ip: '10.9.9.8' });

    expect([(await attempt('1')).status, (await attempt('2')).status, (await attempt('3')).status]).toEqual([401, 401, 401]);

    const locked = await attempt('token-a');
    expect(locked.status).toBe(429);
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('hides packages a reader may not read: they look like those that do not exist', async () => {
    const hidden = await Promise.all(
      [
        '/acme/other',
        '/acme/other/2.0.0',
        '/acme/other/2.0.0.zip',
        '/acme/other/2.0.0/Package.swift',
        '/acme/other/2.0.0/Package.swift?swift-version=5',
        '/acme/none',
        '/acme/sdk/9.9.9',
        '/acme/sdk/9.9.9.zip',
        '/acme/sdk/1.0',
        '/acme/sdk/1.0.0/Package.resolved',
        '/acme/sdk/../other',
        '/acme%2fother',
        '/elsewhere/sdk',
        '/',
        '/login',
      ].map(path => swift.get(path)),
    );

    expect(new Set(hidden.map(({ status, text }) => `${status} ${text}`))).toEqual(new Set(['404 {"status":404,"detail":"Not found"}']));
    expect((await swift.get('/acme/other', { token: 'token-b' })).status).toBe(200);
    expect((await swift.get('/acme/other', { token: PUBLISH_TOKEN })).status).toBe(200);
  });

  it('records the downloads of readers', async () => {
    await swift.get('/acme/sdk/1.0.0.zip', { ip: '10.1.1.1', headers: { 'user-agent': 'SwiftPackageManager/6.1' } });
    await swift.get('/acme/sdk/1.0.0.zip', { headers: { range: 'bytes=5-' } });
    await swift.get('/acme/sdk/1.0.0.zip', { token: PUBLISH_TOKEN });
    await Promise.all(['/acme/sdk', '/acme/sdk/1.0.0', '/acme/sdk/1.0.0/Package.swift'].map(path => swift.get(path)));

    expect(swift.customers.downloads).toEqual([
      { name: 'acme.sdk', version: '1.0.0', reader: expect.objectContaining({ id: 'a' }) as unknown, ip: '10.1.1.1', userAgent: 'SwiftPackageManager/6.1' },
    ]);
    swift.customers.failDownloads = true;
    expect((await swift.get('/acme/sdk/1.0.0.zip')).status).toBe(200);
  });

  it('answers other versions of the protocol and other methods', async () => {
    const accept = (version: number) => swift.get('/acme/sdk', { headers: { accept: `application/vnd.swift.registry.v${version}+json` } });

    expect((await accept(1)).status).toBe(200);
    expect((await accept(2)).status).toBe(400);
    expect(await swift.call('DELETE', '/acme/sdk/1.0.0', { token: PUBLISH_TOKEN })).toMatchObject({ status: 405, headers: { allow: 'GET, HEAD, PUT, POST' } });
  });

  it('does not find an archive that is missing from the storage', async () => {
    await swift.customers.artifacts.delete(swift.customers.keys[0] ?? '');

    expect((await swift.get('/acme/sdk/1.0.0.zip')).status).toBe(404);
  });

  it('passes the requests of other hosts on', async () => {
    expect((await swift.get('/api', { host: 'api.example.com' })).text).toBe('{"api":true}');
    expect((await swift.get('/api')).status).toBe(404);
  });
});

describe('createSwiftRegistry, options', () => {
  it('serves a path next to the API', async () => {
    const swift = await SwiftFixture.start({ url: () => 'https://api.example.com/swift' });
    const host = 'api.example.com';

    expect((await swift.publish('/swift/acme/sdk/1.0.0', undefined, undefined, { host })).headers['location']).toBe('https://api.example.com/swift/acme/sdk/1.0.0');
    expect((await swift.get('/swift/acme/sdk', { host })).text).toContain('https://api.example.com/swift/acme/sdk/1.0.0');
    expect((await swift.call('POST', '/swift/login', { host, token: 'token-a' })).status).toBe(200);
    expect((await swift.get('/api', { host })).text).toBe('{"api":true}');
    await swift.close();
  });

  it('answers the errors of callbacks', async () => {
    const swift = await SwiftFixture.start({
      authenticate: token => {
        throw token === 'expired' ? new SwiftRegistryError(403, 'Your plan has ended') : new Error('database down');
      },
    });

    expect(await swift.get('/acme/sdk', { token: 'expired' })).toMatchObject({ status: 403 });
    expect(detailOf(await swift.get('/acme/sdk', { token: 'expired' }))).toBe('Your plan has ended');
    expect(detailOf(await swift.get('/acme/sdk'))).toBe('Internal registry error');
    await swift.close();
  });

  it('refuses wrong scopes and a short publish token', async () => {
    const options = { url: () => 'https://swift.example.com', authenticate: () => undefined, store: () => undefined as never, artifacts: () => undefined as never };

    [[], ['acme.sdk'], ['-acme'], ['a--b'], ['a'.repeat(40)]].forEach(scopes => expect(() => createSwiftRegistry({ ...options, scopes, publishToken: () => undefined })).toThrow('needs scopes'));
    await expect(SwiftFixture.start({ publishToken: () => 'short' })).rejects.toThrow('at least 32 characters');
  });

  it('publishes nothing without a publish token', async () => {
    const swift = await SwiftFixture.start({ publishToken: () => '' });

    expect((await swift.publish('/acme/sdk/1.0.0')).status).toBe(401);
    expect((await swift.publish('/acme/sdk/1.0.0', undefined, undefined, { token: 'token-a' })).status).toBe(403);
    await swift.close();
  });
});
