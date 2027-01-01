import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

import { FilesystemArtifactStorage } from './filesystem-artifact-storage';
import { Customers, MavenFixture, PUBLISH_TOKEN } from '../../testing/maven-registry/maven-fixture';
import { RegistryClient } from '../../testing/registry/registry-client';
import { MavenVersionExistsError } from './maven-package-store';

const SDK = '/com/acme/sdk';
const PREFIX = `${SDK}/1.0.0/sdk-1.0.0`;
const POM = MavenFixture.pom('com.acme', 'sdk', '1.0.0');
const METADATA = MavenFixture.metadata('com.acme', 'sdk', ['1.0.0']);
/** Module metadata of Gradle that leads to the files */
const moduleOf = (files: Record<string, string>, component: object = { group: 'com.acme', module: 'sdk', version: '1.0.0' }) =>
  JSON.stringify({
    formatVersion: '1.1',
    component,
    variants: [
      { name: 'releaseApiElements', files: Object.entries(files).map(([url, content]) => ({ name: 'sdk-release.aar', url, size: content.length, sha256: MavenFixture.digest('sha256', content) })) },
      { name: 'elsewhere', 'available-at': { url: '../../sdk-jvm/1.0.0/sdk-jvm-1.0.0.module' } },
    ],
  });

describe('createMavenRegistry, publishing', () => {
  let maven: MavenFixture;
  const visible = () => maven.get(`${SDK}/maven-metadata.xml`).then(({ status, text }) => (status === 200 ? [...text.matchAll(/<version>(.*)<\/version>/g)].map(([, version]) => version) : []));
  const release = (versions = ['1.0.0']) => maven.put(`${SDK}/maven-metadata.xml`, MavenFixture.metadata('com.acme', 'sdk', versions));

  beforeEach(async () => {
    maven = await MavenFixture.start({ maxFileBytes: 5000 });
  });

  afterEach(() => maven.close());

  it('publishes a version, which nobody sees before it is complete', async () => {
    await maven.put(`${PREFIX}.jar`, 'jar');
    await maven.put(`${PREFIX}.pom`, POM);

    expect(await visible()).toEqual([]);
    expect((await maven.get(`${PREFIX}.jar`)).status).toBe(404);
    expect((await maven.get(`${PREFIX}.jar`, { token: PUBLISH_TOKEN })).status).toBe(404);

    expect((await release()).status).toBe(201);
    expect(await visible()).toEqual(['1.0.0']);
    expect((await maven.get(`${PREFIX}.jar`)).text).toBe('jar');
    expect(maven.customers.keys).toHaveLength(2);
  });

  it('takes the same publish again, and refuses another content', async () => {
    expect((await maven.publish('com.acme:sdk', '1.0.0')).map(({ status }) => status)).toEqual(Array(8).fill(201));
    expect((await maven.publish('com.acme:sdk', '1.0.0')).map(({ status }) => status)).toEqual(Array(8).fill(201));

    expect(await maven.put(`${PREFIX}.jar`, 'other')).toMatchObject({ status: 409, reason: 'com.acme:sdk:1.0.0 is published and never changes: sdk-1.0.0.jar is not the published file' });
    expect((await maven.put(`${PREFIX}-sources.jar`, 'late')).status).toBe(409);
    expect((await maven.get(`${PREFIX}.jar`)).text).toBe('jar of com.acme:sdk:1.0.0');
    expect(await visible()).toEqual(['1.0.0']);
    expect(maven.customers.keys).toHaveLength(2);
  });

  it('keeps every version when publishes run at the same time', async () => {
    const versions = Array.from({ length: 8 }, (_, index) => `1.${index}.0`);
    // Each client read the metadata before any of the others was done, so it lists only its own version
    const answers = await Promise.all(versions.map(version => maven.publish('com.acme:sdk', version)));

    expect(answers.flat().every(({ status }) => status === 201)).toBe(true);
    expect((await visible()).sort()).toEqual(versions);
  });

  it('never mixes two publishes of one version', async () => {
    await maven.put(`${PREFIX}.jar`, 'first');

    const second = await maven.put(`${PREFIX}.jar`, 'second');
    expect(second.status).toBe(409);
    expect(second.reason).toContain('is being published with another sdk-1.0.0.jar');
    expect(second.headers['retry-after']).toBe('600');

    await maven.put(`${PREFIX}.pom`, POM);
    await release();
    expect((await maven.get(`${PREFIX}.jar`)).text).toBe('first');
  });

  it('starts anew after a publish that was given up', async () => {
    const abandoning = await MavenFixture.start({ abandonedAfter: 50 });

    try {
      await abandoning.put(`${PREFIX}.jar`, 'first');
      await abandoning.put(`${PREFIX}-sources.jar`, 'first sources');
      await new Promise(resolve => setTimeout(resolve, 80));

      const [jar, , , pom] = await abandoning.publish('com.acme:sdk', '1.0.0', { '.jar': 'second' });

      expect([jar?.status, pom?.status]).toEqual([201, 201]);
      expect((await abandoning.get(`${PREFIX}.jar`)).text).toBe('second');
      expect((await abandoning.get(`${PREFIX}-sources.jar`)).status).toBe(404);
      expect(abandoning.customers.keys).toHaveLength(2);
    } finally {
      await abandoning.close();
    }
  });

  it('refuses a checksum that does not match, and takes the file again', async () => {
    await maven.put(`${PREFIX}.jar`, 'damaged');

    expect(await maven.put(`${PREFIX}.jar.sha1`, MavenFixture.digest('sha1', 'jar'))).toMatchObject({ status: 400, reason: 'sdk-1.0.0.jar does not match its sha1 checksum: upload it again' });
    expect(maven.customers.keys).toEqual([]);
    expect((await maven.put(`${PREFIX}.jar`, 'jar')).status).toBe(201);
    expect((await maven.put(`${PREFIX}.jar.sha256`, `${MavenFixture.digest('sha256', 'jar').toUpperCase()}  sdk-1.0.0.jar\n`)).status).toBe(201);
    expect((await maven.put(`${PREFIX}.pom.sha1`, 'x')).reason).toBe('sdk-1.0.0.pom has to be uploaded before its checksum');
    expect((await maven.put(`${PREFIX}.jar.sha1`, 'x'.repeat(2000))).status).toBe(413);
  });

  it.each<[string, Record<string, string>, number, string]>([
    ['without a POM', { '.jar': 'jar' }, 409, 'sdk-1.0.0 is incomplete: sdk-1.0.0.pom was not uploaded'],
    ['without the JAR of the POM', { '.pom': POM }, 409, 'sdk-1.0.0.jar was not uploaded'],
    ['without the AAR of the POM', { '.pom': MavenFixture.pom('com.acme', 'sdk', '1.0.0', '<packaging>aar</packaging>') }, 409, 'sdk-1.0.0.aar was not uploaded'],
    ['without the module metadata the POM tells of', { '.jar': 'jar', '.pom': POM.replace('<project', '<!-- do_not_remove: published-with-gradle-metadata --><project') }, 409, 'sdk-1.0.0.module was not uploaded'],
    ['without a file of the module metadata', { '.pom': POM, '.module': moduleOf({ 'sdk-1.0.0.aar': 'aar' }) }, 409, 'sdk-1.0.0.aar was not uploaded'],
    ['with another file than the module metadata describes', { '.pom': POM, '.aar': 'AAR', '.module': moduleOf({ 'sdk-1.0.0.aar': 'aar' }) }, 409, 'sdk-1.0.0.aar is not the file sdk-1.0.0.module describes'],
    ['with module metadata that leads elsewhere', { '.pom': POM, '.module': moduleOf({ '../../../etc/passwd': '' }) }, 409, '../../../etc/passwd was not uploaded'],
    ['with the module metadata of another version', { '.pom': POM, '.module': moduleOf({}, { group: 'com.acme', module: 'sdk', version: '2.0.0' }) }, 400, 'is not the module metadata of com.acme:sdk:1.0.0'],
    ['with module metadata that is none', { '.pom': POM, '.module': '{"variants":[null]}' }, 400, 'is not Gradle module metadata'],
    ['with the signature of a file that is missing', { '.pom': POM, '.jar': 'jar', '-sources.jar.asc': 'signature' }, 409, 'sdk-1.0.0-sources.jar was not uploaded'],
    ['with the POM of another package', { '.jar': 'jar', '.pom': MavenFixture.pom('com.acme', 'other', '1.0.0') }, 400, 'is not the POM of com.acme:sdk:1.0.0'],
    ['with a POM that is no XML', { '.jar': 'jar', '.pom': 'pom' }, 400, 'is not well-formed XML'],
    ['with entities in the POM', { '.jar': 'jar', '.pom': POM.replace('<project', '<!DOCTYPE project [<!ENTITY x SYSTEM "file:///etc/passwd">]><project') }, 400, 'has a document type'],
  ])('refuses a version %s, and leaves nothing behind', async (_name, files, status, reason) => {
    await Object.entries(files).reduce((previous, [suffix, content]) => previous.then(() => maven.put(`${PREFIX}${suffix}`, content)), Promise.resolve<unknown>(undefined));

    const answer = await release();

    expect(answer.status).toBe(status);
    expect(answer.reason).toContain(reason);
    expect(await visible()).toEqual([]);
    expect(maven.customers.keys).toEqual([]);
    // The next publish does not have to wait
    expect((await maven.publish('com.acme:sdk', '1.0.0', { '.jar': 'next' })).every(({ status: next }) => next === 201)).toBe(true);
  });

  it.each<[string, Record<string, string>]>([
    ['an AAR with module metadata', { '.aar': 'aar', '.pom': MavenFixture.pom('com.acme', 'sdk', '1.0.0', '<packaging>aar</packaging>'), '.module': moduleOf({ 'sdk-1.0.0.aar': 'aar' }), '.aar.asc': 'signature' }],
    ['a platform without a file', { '.pom': MavenFixture.pom('com.acme', 'sdk', '1.0.0', '<packaging>pom</packaging>') }],
    ['a POM with the group and version of its parent', { '.jar': 'jar', '.pom': '<project><parent><groupId>com.acme</groupId><artifactId>parent</artifactId><version>1.0.0</version></parent><artifactId>sdk</artifactId></project>' }],
    ['the module of a platform, described elsewhere', { '.pom': POM, '.klib': 'klib', '.module': moduleOf({ 'sdk-1.0.0.klib': 'klib' }, { url: '../../kmp/1.0.0/kmp-1.0.0.module', group: 'com.acme', module: 'kmp', version: '1.0.0' }) }],
  ])('publishes %s', async (_name, files) => {
    await Object.entries(files).reduce((previous, [suffix, content]) => previous.then(() => maven.put(`${PREFIX}${suffix}`, content)), Promise.resolve<unknown>(undefined));

    expect((await release()).reason).toBe('Created');
    expect(await visible()).toEqual(['1.0.0']);
  });

  it('refuses metadata that does not fit', async () => {
    const reasonOf = (body: string) => maven.put(`${SDK}/maven-metadata.xml`, body).then(({ status, reason }) => `${status} ${reason}`);

    expect(await reasonOf(METADATA)).toBe('409 sdk-1.0.0 is incomplete: sdk-1.0.0.pom was not uploaded');
    expect(await reasonOf(MavenFixture.metadata('com.acme', 'other', ['1.0.0']))).toBe('400 maven-metadata.xml does not list versions of com.acme:sdk');
    expect(await reasonOf(MavenFixture.metadata('com.acme', 'sdk', []))).toBe('400 maven-metadata.xml does not list versions of com.acme:sdk');
    expect(await reasonOf(`<!DOCTYPE metadata [<!ENTITY a "b">]>${METADATA}`)).toBe('400 maven-metadata.xml has a document type, which is not accepted');
  });

  it('refuses snapshots and paths without a meaning', async () => {
    const statusOf = (path: string) => maven.put(path, 'x').then(({ status }) => status);

    expect(await maven.put(`${SDK}/1.0-SNAPSHOT/sdk-1.0-SNAPSHOT.jar`, 'x')).toMatchObject({ status: 400, reason: expect.stringContaining('Snapshots cannot be published here') });
    expect((await maven.put(`${SDK}/1.0-SNAPSHOT/sdk-1.0-20270101.120000-1.jar`, 'x')).reason).toContain('Snapshots cannot be published here');
    expect(await statusOf(`${SDK}/1.0.0/../../../../../etc/passwd`)).toBe(400);
    expect(await statusOf(`${SDK}/%2e%2e%2f1.0.0/sdk-1.0.0.jar`)).toBe(400);
    expect(await statusOf(`${SDK}/1.0.0/sdk-1.0.0.jar%00`)).toBe(400);
    expect(maven.customers.keys).toEqual([]);
  });

  it('lets only the publisher publish', async () => {
    expect((await maven.put(`${PREFIX}.jar`, 'x', { token: '' })).status).toBe(401);
    expect(await maven.put(`${PREFIX}.jar`, 'x', { token: 'token-a' })).toMatchObject({ status: 403, reason: 'This token cannot publish packages' });
    expect((await maven.put(`${SDK}/maven-metadata.xml`, METADATA, { token: 'token-a' })).status).toBe(403);
    expect(maven.customers.keys).toEqual([]);
  });

  it('refuses a file that is too large, whether its size is told or not', async () => {
    const endless = Readable.from(
      (function* () {
        for (;;) {
          yield Buffer.alloc(1000);
        }
      })(),
    );
    const told = await maven.put(`${PREFIX}.jar`, Buffer.alloc(5001));
    const untold = await maven.put(`${PREFIX}.jar`, endless).finally(() => endless.destroy());

    expect(told).toMatchObject({ status: 413, reason: 'The file is larger than 5000 bytes' });
    expect(untold.status).toBe(413);
    expect(maven.customers.keys).toEqual([]);
    expect((await maven.put(`${PREFIX}.jar`, Buffer.alloc(5000))).status).toBe(201);
  });

  it('answers a client that sends all of a file that is too large before it reads', async () => {
    const large = Buffer.alloc(20 * 1024 * 1024);

    expect((await maven.put(`${PREFIX}.jar`, large)).status).toBe(413);
    expect((await maven.put(`${PREFIX}.jar`, Readable.from([large, large]))).status).toBe(413);
    expect((await maven.put(`${PREFIX}.jar`, large, { token: '' })).status).toBe(401);
  });

  it('keeps the files when the record fails, so that the client can send its last request again', async () => {
    await maven.put(`${PREFIX}.jar`, 'jar');
    await maven.put(`${PREFIX}.pom`, POM);

    const add = vi.spyOn(maven.customers.store, 'addVersion').mockRejectedValueOnce(new Error('database down'));

    expect((await release()).status).toBe(500);
    expect((await release()).status).toBe(201);
    expect(add).toHaveBeenCalledTimes(2);
    expect((await maven.get(`${PREFIX}.jar`)).text).toBe('jar');
  });

  it('keeps the files of a version whose record was kept though it failed', async () => {
    await maven.put(`${PREFIX}.jar`, 'jar');
    await maven.put(`${PREFIX}.pom`, POM);

    const { store } = maven.customers;
    const add = store.addVersion.bind(store);
    vi.spyOn(store, 'addVersion').mockImplementationOnce(version => add(version).then(() => Promise.reject(new Error('connection lost'))));

    expect((await release()).status).toBe(500);
    expect((await release()).status).toBe(201);
    expect((await maven.get(`${PREFIX}.jar`)).text).toBe('jar');
  });

  it('answers 409 when another replica recorded the version first', async () => {
    await maven.put(`${PREFIX}.jar`, 'jar');
    await maven.put(`${PREFIX}.pom`, POM);
    vi.spyOn(maven.customers.store, 'addVersion').mockRejectedValueOnce(new MavenVersionExistsError('com.acme:sdk', '1.0.0'));

    expect(await release()).toMatchObject({ status: 409, reason: 'com.acme:sdk:1.0.0 already exists; published versions are immutable' });
    expect(maven.customers.keys).toEqual([]);
  });
});

describe('createMavenRegistry on a file system', () => {
  let root: string;
  let maven: MavenFixture;
  const files = () => readdir(root, { recursive: true, withFileTypes: true }).then(entries => entries.filter(entry => entry.isFile()).map(({ name }) => name));

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'maven-'));

    const customers = new Customers();
    customers.artifacts = new FilesystemArtifactStorage(root);
    maven = await MavenFixture.start({}, customers);
  });

  afterEach(() => maven.close().then(() => rm(root, { recursive: true, force: true })));

  it('streams a large file both ways, without holding it in memory', async () => {
    const size = 150 * 1024 * 1024;
    const chunk = Buffer.alloc(64 * 1024, 'x');
    const measure = { peak: 0 };
    const before = process.memoryUsage().arrayBuffers;
    const timer = setInterval(() => (measure.peak = Math.max(measure.peak, process.memoryUsage().arrayBuffers - before)), 5);
    const content = Readable.from(Array.from({ length: size / chunk.length }, () => chunk));

    expect((await maven.put(`${PREFIX}.jar`, content)).status).toBe(201);
    clearInterval(timer);
    expect(measure.peak).toBeLessThan(size / 2);

    await maven.put(`${PREFIX}.pom`, POM);
    await maven.put(`${SDK}/maven-metadata.xml`, METADATA);

    const head = await maven.call('HEAD', `${PREFIX}.jar`, { token: 'token-a' });
    const end = await maven.get(`${PREFIX}.jar`, { headers: { range: 'bytes=-5' } });

    expect(head.headers['content-length']).toBe(String(size));
    expect(end).toMatchObject({ status: 206, text: 'xxxxx' });
  });

  it('leaves nothing of an upload that breaks off', async () => {
    const request = httpRequest({
      host: '127.0.0.1',
      port: maven.port,
      method: 'PUT',
      path: `${PREFIX}.jar`,
      headers: { host: 'maven.example.com', authorization: RegistryClient.basic(PUBLISH_TOKEN), 'content-length': '1000' },
    });
    request.on('error', () => undefined);
    request.write('the first part');
    await vi.waitFor(async () => expect(await files()).toHaveLength(1));
    request.destroy();

    await vi.waitFor(async () => expect(await files()).toEqual([]));
    expect((await maven.put(`${PREFIX}.jar`, 'jar')).status).toBe(201);
  });

  it('keeps the files under the folder of the package', async () => {
    await maven.publish('com.acme:sdk', '1.0.0');

    expect((await readdir(join(root, 'maven/com/acme/sdk/1.0.0'))).map(name => name.slice(37)).sort()).toEqual(['sdk-1.0.0.jar', 'sdk-1.0.0.pom']);
  });
});
