import { createMavenRegistry } from './create-maven-registry';
import { MavenFixture, PUBLISH_TOKEN } from '../../testing/maven-registry/maven-fixture';
import { MavenRegistryError } from './maven-registry-error';

const AAR = '/com/acme/sdk/1.0.0/sdk-1.0.0.aar';
const JAR = '/com/acme/sdk/1.0.0/sdk-1.0.0.jar';

describe('createMavenRegistry, reading', () => {
  let maven: MavenFixture;

  beforeEach(async () => {
    maven = await MavenFixture.start();
    await maven.publish('com.acme:sdk', '1.0.0', { '.aar': 'content of the AAR', '.aar.asc': 'signature' });
    await maven.publish('com.acme:other', '2.0.0');
  });

  afterEach(() => maven.close());

  it('serves the files of a version with their checksums', async () => {
    const aar = await maven.get(AAR);

    expect(aar).toMatchObject({ status: 200, text: 'content of the AAR' });
    expect(aar.headers).toMatchObject({
      'content-type': 'application/octet-stream',
      'content-length': '18',
      'cache-control': 'private, max-age=0',
      'accept-ranges': 'bytes',
      'x-checksum-sha1': MavenFixture.digest('sha1', 'content of the AAR'),
      'x-content-type-options': 'nosniff',
    });
    expect((await maven.get(AAR.replace('.aar', '.pom'))).headers['content-type']).toMatch('application/xml');
    expect((await maven.get(`${AAR}.asc`)).text).toBe('signature');

    await Promise.all(
      ['md5', 'sha1', 'sha256', 'sha512'].map(async algorithm => expect((await maven.get(`${AAR}.${algorithm}`)).text).toBe(MavenFixture.digest(algorithm, 'content of the AAR'))),
    );
    expect((await maven.get(`${AAR}.asc.sha256`)).text).toBe(MavenFixture.digest('sha256', 'signature'));
  });

  it('writes maven-metadata.xml from the published versions', async () => {
    await maven.publish('com.acme:sdk', '1.1.0', {}, ['1.0.0', '1.1.0']);

    const { text, headers } = await maven.get('/com/acme/sdk/maven-metadata.xml');

    expect(headers['content-type']).toMatch('application/xml');
    expect(text).toContain('<groupId>com.acme</groupId>\n  <artifactId>sdk</artifactId>');
    expect(text).toContain('<latest>1.1.0</latest>\n    <release>1.1.0</release>');
    expect(text.match(/<version>.*<\/version>/g)).toEqual(['<version>1.0.0</version>', '<version>1.1.0</version>']);
    expect(text).toMatch(/<lastUpdated>20\d{12}<\/lastUpdated>/);
    expect((await maven.get('/com/acme/sdk/maven-metadata.xml.sha1')).text).toBe(MavenFixture.digest('sha1', text));
  });

  it('answers HEAD without content', async () => {
    const answer = await maven.call('HEAD', AAR, { token: 'token-a' });

    expect(answer).toMatchObject({ status: 200, text: '' });
    expect(answer.headers['content-length']).toBe('18');
    expect((await maven.call('HEAD', AAR.replace('1.0.0/', '9.0.0/'), { token: 'token-a' })).status).toBe(404);
  });

  it('answers conditional requests', async () => {
    const { headers } = await maven.get(AAR);
    const etag = String(headers['etag']);
    const modified = String(headers['last-modified']);
    const statusOf = (conditions: Record<string, string>) => maven.get(AAR, { headers: conditions }).then(({ status }) => status);

    expect(await statusOf({ 'if-none-match': etag })).toBe(304);
    expect(await statusOf({ 'if-none-match': '"other"' })).toBe(200);
    expect(await statusOf({ 'if-modified-since': modified })).toBe(304);
    expect(await statusOf({ 'if-modified-since': new Date(0).toUTCString() })).toBe(200);
    expect(await statusOf({ 'if-unmodified-since': modified })).toBe(200);
    expect(await statusOf({ 'if-unmodified-since': new Date(0).toUTCString() })).toBe(412);
    expect(await statusOf({ 'if-match': etag })).toBe(200);
    expect(await statusOf({ 'if-match': '"other"' })).toBe(412);
  });

  it('serves a part of a file, as Maven asks to go on with a download', async () => {
    const { headers } = await maven.get(AAR);
    const rest = await maven.get(AAR, { headers: { range: 'bytes=11-', 'if-unmodified-since': String(headers['last-modified']), 'accept-encoding': 'identity' } });

    expect(rest).toMatchObject({ status: 206, text: 'the AAR' });
    expect(rest.headers).toMatchObject({ 'content-range': 'bytes 11-17/18', 'content-length': '7' });
    expect((await maven.get(AAR, { headers: { range: 'bytes=-3' } })).text).toBe('AAR');
    expect((await maven.get(AAR, { headers: { range: 'bytes=0-6', 'if-range': String(headers['etag']) } })).text).toBe('content');
    expect((await maven.get(AAR, { headers: { range: 'bytes=0-6', 'if-range': '"other"' } })).status).toBe(200);
    expect((await maven.get(AAR, { headers: { range: 'bytes=0-1,5-6' } })).text).toBe('content of the AAR');
    expect((await maven.get(AAR, { headers: { range: 'nonsense' } })).status).toBe(200);
    expect(await maven.get(AAR, { headers: { range: 'bytes=18-' } })).toMatchObject({ status: 416, headers: { 'content-range': 'bytes */18' } });
    expect((await maven.get('/com/acme/sdk/maven-metadata.xml', { headers: { range: 'bytes=0-4' } })).text).toBe('<?xml');
  });

  it('asks for credentials, in the same way for what exists and what does not', async () => {
    const answers = await Promise.all([AAR, '/com/acme/none/maven-metadata.xml', '/', '/%zz'].map(path => maven.get(path, { token: '' })));

    answers.forEach(answer => {
      expect(answer).toMatchObject({ status: 401, reason: createMavenRegistry.UNAUTHORIZED.missing, text: createMavenRegistry.UNAUTHORIZED.missing });
      expect(answer.headers['www-authenticate']).toBe('Basic realm="acme"');
    });
  });

  it('takes the token as the password, or as a bearer token', async () => {
    expect((await maven.get(AAR, { token: '', headers: { authorization: 'Bearer token-a' } })).status).toBe(200);
    expect(await maven.get(AAR, { token: 'guess' })).toMatchObject({ status: 401, reason: createMavenRegistry.UNAUTHORIZED.invalid });
  });

  it('locks an IP out after too many failed tokens', async () => {
    const attempt = (token: string) => maven.get(AAR, { token, ip: '10.9.9.9' });

    expect((await attempt('1')).status).toBe(401);
    expect((await attempt('2')).status).toBe(401);
    expect((await attempt('3')).status).toBe(401);

    const locked = await attempt('token-a');
    expect(locked.status).toBe(429);
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('hides packages a reader may not read: they look like those that do not exist', async () => {
    const hidden = await Promise.all(
      [
        '/com/acme/other/maven-metadata.xml',
        '/com/acme/other/2.0.0/other-2.0.0.jar',
        '/com/acme/other/2.0.0/other-2.0.0.jar.sha1',
        '/com/acme/none/maven-metadata.xml',
        '/com/acme/sdk/9.9.9/sdk-9.9.9.pom',
        '/org/elsewhere/lib/maven-metadata.xml',
        '/com/acme/sdk/../other/maven-metadata.xml',
        '/com/acme%2fother/maven-metadata.xml',
      ].map(path => maven.get(path)),
    );
    const comparable = hidden.map(({ status, reason, text, headers: { date: _date, ...headers } }) => ({ status, reason, text, headers }));

    expect(comparable[0]).toMatchObject({ status: 404, reason: 'Not found', text: 'Not found' });
    comparable.forEach(answer => expect(answer).toEqual(comparable[0]));
    expect((await maven.get('/com/acme/other/maven-metadata.xml', { token: 'token-b' })).status).toBe(200);
    expect((await maven.get('/com/acme/other/maven-metadata.xml', { token: PUBLISH_TOKEN })).status).toBe(200);
  });

  it('serves subgroups of its groups, and no group that only begins alike', async () => {
    await maven.publish('com.acme.android:camera', '1.0.0');

    expect((await maven.get('/com/acme/android/camera/maven-metadata.xml')).status).toBe(200);
    expect(await maven.put('/com/acmefake/sdk/1.0.0/sdk-1.0.0.jar', 'x')).toMatchObject({ status: 400, reason: 'Only packages of com.acme can be published here' });
  });

  it('records downloads of content, once, and sends the file when the record fails', async () => {
    await maven.get(JAR, { headers: { 'user-agent': 'Gradle/9' } });
    await maven.get(JAR, { headers: { range: 'bytes=3-' } });
    await maven.call('HEAD', JAR, { token: 'token-a' });
    await Promise.all([`${JAR}.sha1`, JAR.replace('.jar', '.pom'), `${AAR}.asc`, '/com/acme/sdk/maven-metadata.xml'].map(path => maven.get(path)));
    await maven.get(JAR, { token: PUBLISH_TOKEN });

    expect(maven.customers.downloads).toEqual([
      { name: 'com.acme:sdk', version: '1.0.0', file: 'sdk-1.0.0.jar', reader: expect.objectContaining({ id: 'a' }), ip: expect.any(String), userAgent: 'Gradle/9' },
    ]);

    maven.customers.failDownloads = true;
    expect((await maven.get(JAR)).status).toBe(200);
  });

  it('does not find a file that is missing from the storage', async () => {
    await Promise.all(maven.customers.keys.map(key => maven.customers.artifacts.delete(key)));

    expect((await maven.get(AAR)).status).toBe(404);
  });

  it('passes other hosts on to the app, and refuses other methods', async () => {
    expect((await maven.call('GET', '/api', { host: 'api.example.com' })).text).toBe('{"api":true}');
    expect(await maven.call('DELETE', AAR, { token: PUBLISH_TOKEN })).toMatchObject({ status: 405, headers: { allow: 'GET, HEAD, PUT' } });
  });
});

describe('createMavenRegistry, options', () => {
  const start = (options: Parameters<typeof MavenFixture.start>[0], use: (maven: MavenFixture) => Promise<void>) =>
    MavenFixture.start(options).then(maven => use(maven).finally(() => maven.close()));

  it('answers with the errors of the callbacks, and hides unexpected ones', () =>
    start(
      {
        authenticate: token => {
          throw token === 'ended' ? new MavenRegistryError(403, 'Your subscription ended on 1 May – renew it') : new Error(`no database for ${token}`);
        },
      },
      async maven => {
        expect(await maven.get(AAR, { token: 'ended' })).toMatchObject({ status: 403, reason: 'Your subscription ended on 1 May ? renew it', text: 'Your subscription ended on 1 May – renew it' });
        expect(await maven.get(AAR)).toMatchObject({ status: 500, text: 'Internal registry error' });
      },
    ));

  it('serves a path of a host', () =>
    start({ url: () => 'https://api.example.com/maven' }, async maven => {
      expect((await maven.get(`/maven${AAR}`, { host: 'api.example.com' })).status).toBe(404);
      expect((await maven.get('/api', { host: 'api.example.com' })).status).toBe(200);
    }));

  it('refuses every publish without a publish token', () =>
    start({ publishToken: () => '' }, async maven => {
      expect((await maven.put(JAR, 'x')).status).toBe(401);
      expect((await maven.put(JAR, 'x', { token: 'token-a' })).status).toBe(403);
    }));

  it('tells a health check whether the storage is writable', () =>
    start({}, async maven => {
      await expect(maven.customers.artifacts.checkWritable()).resolves.toBeUndefined();
    }));

  it('needs valid groups and a long publish token', async () => {
    const options = { url: () => 'http://maven.example.com', authenticate: () => undefined } as never;

    expect(() => createMavenRegistry({ ...(options as object), groups: [] } as never)).toThrow('needs groups');
    expect(() => createMavenRegistry({ ...(options as object), groups: ['com/acme'] } as never)).toThrow('needs groups');
    await expect(start({ publishToken: () => 'short' }, async () => undefined)).rejects.toThrow('at least 32 characters');
  });
});
