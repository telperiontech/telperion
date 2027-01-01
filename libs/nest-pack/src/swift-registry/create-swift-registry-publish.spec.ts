import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough, Readable } from 'node:stream';

import { FilesystemArtifactStorage } from './filesystem-artifact-storage';
import { SwiftVersionExistsError } from './swift-package-store';
import { Customers, MANIFEST, type Part, PUBLISH_TOKEN, SwiftFixture } from '../../testing/swift-registry/swift-fixture';
import { zipOf } from '../../testing/swift-registry/zip-fixture';
import { MemorySwiftPackageStore } from './testing';

const PATH = '/acme/sdk/1.0.0';
const ARCHIVE = SwiftFixture.archive();
const source: Part = { name: 'source-archive', content: ARCHIVE };
const detailOf = ({ text }: { text: string }) => (JSON.parse(text) as { detail: string }).detail;

describe('createSwiftRegistry, publishing', () => {
  let swift: SwiftFixture;
  const put = (parts: readonly Part[], headers: Record<string, string> = {}) => swift.put(PATH, SwiftFixture.multipart(parts), { headers });
  /** Nothing is published, and nothing stays in the storage */
  const expectNothing = async () => {
    expect((await swift.get(PATH)).status).toBe(404);
    expect(swift.customers.keys).toEqual([]);
  };

  beforeEach(async () => {
    swift = await SwiftFixture.start({ maxArchiveBytes: 100_000 });
  });

  afterEach(() => swift.close());

  it('publishes a version', async () => {
    const answer = await swift.publish(PATH, ARCHIVE, { description: 'The SDK' });

    expect(answer).toMatchObject({ status: 201, headers: { 'content-version': '1', location: 'https://swift.example.com/acme/sdk/1.0.0' } });
    expect(swift.customers.keys).toEqual([expect.stringMatching(/^swift\/acme\/sdk\/1\.0\.0\/[0-9a-f-]{36}\.zip$/)]);
    expect(await swift.customers.store.version('acme.sdk', '1.0.0')).toMatchObject({
      name: 'acme.sdk',
      size: ARCHIVE.length,
      sha256: SwiftFixture.sha256(ARCHIVE),
      signature: null,
      manifests: [{ file: 'Package.swift', toolsVersion: '5.9', content: MANIFEST }],
      repositories: [],
    });
  });

  it('keeps the signature of a signed version', async () => {
    const signed = [source, { name: 'source-archive-signature', content: 'signature' }, { name: 'metadata', content: '{}' }, { name: 'metadata-signature', content: 'other' }];
    expect((await put(signed, { 'x-swift-package-signature-format': 'cms-1.0.0' })).status).toBe(201);

    const base64 = Buffer.from('signature').toString('base64');

    expect((JSON.parse((await swift.get(PATH)).text) as { resources: unknown[] }).resources).toEqual([
      expect.objectContaining({ signing: { signatureBase64Encoded: base64, signatureFormat: 'cms-1.0.0' } }),
    ]);
    expect((await swift.get(`${PATH}.zip`)).headers).toMatchObject({ 'x-swift-package-signature-format': 'cms-1.0.0', 'x-swift-package-signature': base64 });
  });

  it('refuses a signature that is not complete', async () => {
    const signature = { name: 'source-archive-signature', content: 'signature' };
    const format = { 'x-swift-package-signature-format': 'cms-1.0.0' };
    const answers = [
      await put([source, signature]),
      await put([source], format),
      await put([source, { name: 'metadata-signature', content: 'x' }]),
      await put([source, { ...signature, content: '' }], format),
      await put([source, signature], { 'x-swift-package-signature-format': 'a b' }),
    ];
    expect(answers.map(({ status }) => status)).toEqual([400, 400, 400, 400, 400]);
    await expectNothing();
  });

  it('lets only the publish token publish, into its scopes', async () => {
    expect(await swift.publish(PATH, ARCHIVE, undefined, { token: 'token-a' })).toMatchObject({ status: 403 });
    expect(await swift.publish('/elsewhere/sdk/1.0.0')).toMatchObject({ status: 422 });

    const wrong = await Promise.all(['/acme/sdk', '/acme/sdk/1.0', '/acme/sdk/01.0.0', '/acme/sdk/1.0.0.zip', '/acme/sdk/1.0.0-rc.zip', '/acme/sdk/1.0.0/Package.swift', '/login', '/acme/a.b/1.0.0', `/acme/sdk/1.0.0-${'a'.repeat(130)}`].map(path => swift.publish(path)));
    expect(new Set(wrong.map(({ status }) => status))).toEqual(new Set([400]));
    expect(swift.customers.keys).toEqual([]);
  });

  it('never changes a published version', async () => {
    await swift.publish(PATH, ARCHIVE, { description: 'one' });

    const other = SwiftFixture.archive([{ path: 'sdk/other.swift' }]);

    expect((await swift.publish(PATH, ARCHIVE, { description: 'one' })).status).toBe(201);
    expect(detailOf(await swift.publish(PATH, other, { description: 'one' }))).toContain('acme.sdk 1.0.0 is published and never changes');
    expect((await swift.publish(PATH, ARCHIVE, { description: 'two' })).status).toBe(409);
    expect(swift.customers.keys).toHaveLength(1);
    expect((await swift.get(`${PATH}.zip`)).body.equals(ARCHIVE)).toBe(true);
  });

  it('records one of two publishes at the same time', async () => {
    const answers = await Promise.all([1, 2, 3, 4].map(number => swift.publish(PATH, SwiftFixture.archive([{ path: `sdk/${number}.swift` }]))));

    expect(answers.map(({ status }) => status).sort()).toEqual([201, 409, 409, 409]);
    expect(swift.customers.keys).toHaveLength(1);
    expect((await swift.get(`${PATH}.zip`)).status).toBe(200);
  });

  it('keeps an archive the store recorded before it failed, and no other', async () => {
    const { store } = swift.customers;
    const add = store.addVersion.bind(store);
    store.addVersion = () => Promise.reject(new Error('database down'));
    expect((await swift.publish(PATH)).status).toBe(500);
    expect(swift.customers.keys).toEqual([]);

    store.addVersion = version => add(version).then(() => Promise.reject(new Error('connection lost')));
    expect((await swift.publish(PATH)).status).toBe(500);
    expect((await swift.get(`${PATH}.zip`)).status).toBe(200);
  });

  it('refuses a body that is not as clients write it', async () => {
    const send = (body: string | Buffer, type?: string) => swift.put(PATH, body, { headers: type === undefined ? {} : { 'content-type': type } });
    const whole = SwiftFixture.multipart([source]);
    const named = (...headers: string[]) => SwiftFixture.multipart([{ ...source, headers }]);
    const disposition = 'Content-Disposition: form-data; name="source-archive"';
    const malformed = [
      '',
      '--b-1',
      '--b-1--\r\n',
      'text before',
      Buffer.concat([Buffer.from('preamble\r\n'), whole]),
      Buffer.concat([whole, Buffer.from('epilogue')]),
      whole.subarray(0, -8),
      whole.subarray(0, 200),
      SwiftFixture.multipart([source, source]),
      SwiftFixture.multipart([source, { name: 'other', content: '' }]),
      SwiftFixture.multipart([source, { name: 'constructor', content: '' }]),
      SwiftFixture.multipart([{ name: 'metadata', content: '{}' }]),
      named('Content-Type: application/zip'),
      named(disposition, disposition),
      named(disposition, ' folded'),
      named('Content-Disposition: attachment; name="source-archive"'),
      named(disposition, 'Content-Transfer-Encoding: base64'),
    ];
    const statuses = await malformed.reduce<Promise<number[]>>(async (done, body) => [...(await done), (await send(body)).status], Promise.resolve([]));

    expect(statuses).toEqual(malformed.map(() => 400));
    expect((await Promise.all(['application/zip', 'multipart/form-data', 'multipart/mixed; boundary=x', `multipart/form-data; boundary=${'x'.repeat(71)}`].map(type => send(whole, type)))).map(({ status }) => status)).toEqual([415, 415, 415, 415]);
    await expectNothing();
  });

  it('reads a body however it is cut into pieces, with boundaries in its content', async () => {
    const tricky = SwiftFixture.archive([{ path: 'sdk/data', content: '\r\n--b-\r\n--b\r\n\r\n--b-', stored: true }]);
    const body = SwiftFixture.multipart([source, { name: 'metadata', content: '{"a":1}' }].map(part => (part.name === 'metadata' ? part : { ...part, content: tricky })));
    const sizes = [1, 2, 3, 7, 1000];
    const answers = await Promise.all(
      sizes.map(size => {
        const pieces = Array.from({ length: Math.ceil(body.length / size) }, (_, index) => body.subarray(index * size, (index + 1) * size));

        return swift.put(`/acme/sdk/1.0.${size}`, Readable.from(pieces, { objectMode: false }));
      }),
    );
    expect(answers.map(({ status }) => status)).toEqual(sizes.map(() => 201));
    await Promise.all(sizes.map(async size => expect((await swift.get(`/acme/sdk/1.0.${size}.zip`)).body.equals(tricky)).toBe(true)));
  });

  it('refuses parts that are too large, whether or not the request tells its size', async () => {
    const large = SwiftFixture.multipart([{ ...source, content: Buffer.alloc(100_001) }]);

    expect((await swift.put(PATH, large)).status).toBe(413);
    expect((await swift.put(PATH, Readable.from([large]))).status).toBe(413);
    expect((await swift.put(PATH, Buffer.alloc(1_400_000))).status).toBe(413);
    expect((await put([source, { name: 'metadata', content: `{"a":"${'x'.repeat(1024 * 1024)}"}` }])).status).toBe(413);
    expect((await put([source, { name: 'source-archive-signature', content: 'x'.repeat(33_000) }])).status).toBe(413);
    expect((await put([{ ...source, headers: [`X-Long: ${'x'.repeat(9000)}`] }])).status).toBe(413);
    await expectNothing();
  });

  it('refuses metadata that is no JSON object, or has no URLs', async () => {
    const answers = await Promise.all(['', 'text', '[]', 'null', '{"a":"\\u0000"}', '{"repositoryURLs":"x"}', '{"repositoryURLs":[1]}', '{"repositoryURLs":["no url"]}'].map(content => put([source, { name: 'metadata', content }])));

    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 422));
    await expectNothing();
  });

  it('tells what is wrong with an archive', async () => {
    expect(detailOf(await swift.publish(PATH, Buffer.from('no archive')))).toBe("The source archive can't be read: it is not a ZIP archive");
    expect(detailOf(await swift.publish(PATH, zipOf([{ path: 'sdk/', mode: 0o040755 }])))).toBe("The source archive can't be published: it has no Package.swift");
    await expectNothing();
  });

  it('leaves nothing of an upload that breaks off', async () => {
    const root = await mkdtemp(join(tmpdir(), 'swift-registry-'));
    const customers = new Customers();
    customers.artifacts = new FilesystemArtifactStorage(root);

    const other = await SwiftFixture.start({}, customers);
    const broken = new PassThrough();
    const files = () => readdir(root, { recursive: true, withFileTypes: true }).then(entries => entries.filter(entry => entry.isFile()));
    const upload = other.put(PATH, broken).catch((error: unknown) => error);
    broken.write(SwiftFixture.multipart([source]).subarray(0, 250));
    await vi.waitFor(async () => expect(await files()).toHaveLength(1));
    expect((await other.get(PATH)).status).toBe(404);
    (other.app.getHttpServer() as { closeAllConnections(): void }).closeAllConnections();
    expect(await upload).toBeInstanceOf(Error);
    await vi.waitFor(async () => expect(await files()).toEqual([]));
    expect((await other.publish(PATH)).status).toBe(201);
    expect(await files()).toHaveLength(1);
    await other.close();
    await rm(root, { recursive: true });
  });

  it('has a memory store that refuses a version twice', async () => {
    const store = new MemorySwiftPackageStore();
    const version = { name: 'acme.sdk', version: '1.0.0' } as never;
    await store.addVersion(version);

    await expect(store.addVersion(version)).rejects.toBeInstanceOf(SwiftVersionExistsError);
    expect(PUBLISH_TOKEN).toHaveLength(32);
  });
});
