import type { ImageSource, SourceManifestRequest } from './image-source';
import { ReleasedContent } from './released-content';
import { MemoryImageSource } from './testing';

const REPOSITORY = 'acme-corp/server';
const isVersion = (tag: string) => Promise.resolve(/^\d+\.\d+\.\d+$/.test(tag));
const NOWHERE = `sha256:${'0'.repeat(64)}`;

describe('ReleasedContent', () => {
  const clock = { now: 0 };
  let source: MemoryImageSource;
  let content: ReleasedContent;

  beforeEach(() => {
    clock.now = 0;
    source = new MemoryImageSource();
    content = new ReleasedContent(source, REPOSITORY, isVersion, () => clock.now);
  });

  it('knows what a tag leads to once its manifests were read, without a search', async () => {
    const image = source.add(REPOSITORY, '1.0.0');
    const tags = vi.spyOn(source, 'tags');

    expect((await content.manifest('1.0.0'))?.digest).toBe(image.index);
    expect((await content.manifest(String(image.platforms['linux/amd64'])))?.digest).toBe(image.platforms['linux/amd64']);
    expect(await content.find(String(image.configs['linux/amd64']))).toMatchObject({ kind: 'config', tag: '1.0.0', manifest: image.platforms['linux/amd64'] });
    expect(await content.find(String(image.layers[0]))).toMatchObject({ kind: 'blob', tag: '1.0.0' });
    expect(tags).not.toHaveBeenCalled();
  });

  it('finds a digest nobody led to yet, newest version first', async () => {
    const images = Array.from({ length: 12 }, (_, minor) => source.add(REPOSITORY, `1.${minor}.0`));
    const manifest = vi.spyOn(source, 'manifest');

    expect(await content.find(String(images[11]?.layers[0]))).toMatchObject({ tag: '1.11.0' });
    // The newest five tags, an index and a manifest each
    expect(manifest).toHaveBeenCalledTimes(10);
    expect(await content.find(String(images[0]?.layers[0]))).toMatchObject({ tag: '1.0.0' });
  });

  it('does not find what only an unreleased tag leads to, by digest neither', async () => {
    source.add(REPOSITORY, '1.0.0');

    const development = source.add(REPOSITORY, 'main');

    expect(await content.manifest('main')).toBeUndefined();
    expect(await content.manifest(development.index)).toBeUndefined();
    expect(await content.manifest(String(development.platforms['linux/amd64']))).toBeUndefined();
    expect(await content.find(String(development.configs['linux/amd64']))).toBeUndefined();
    expect(await content.find(String(development.layers[0]))).toBeUndefined();
  });

  it('searches once for digests asked for at the same time or again', async () => {
    source.add(REPOSITORY, '1.0.0');

    const [tags, manifest] = [vi.spyOn(source, 'tags'), vi.spyOn(source, 'manifest')];

    await Promise.all([content.find(NOWHERE), content.find(NOWHERE.replace(/0$/, '1'))]);
    await content.find(NOWHERE);
    expect(tags).toHaveBeenCalledTimes(1);
    expect(manifest).toHaveBeenCalledTimes(2);
  });

  it('finds a version released since the last search after a minute', async () => {
    source.add(REPOSITORY, '1.0.0');
    await content.find(NOWHERE);

    const next = source.add(REPOSITORY, '1.1.0');

    expect(await content.find(next.index)).toBeUndefined();
    clock.now = 60_000;
    expect(await content.find(next.index)).toMatchObject({ tag: '1.1.0' });
  });

  it('forgets the content of a tag that moved within an hour', async () => {
    const withdrawn = source.add(REPOSITORY, '1.0.0', { layers: ['broken'] });
    await content.manifest('1.0.0');
    source.add(REPOSITORY, '1.0.0', { layers: ['fixed'] });

    expect(await content.manifest(withdrawn.index)).toBeDefined();
    clock.now = 3_600_000;
    expect(await content.manifest(withdrawn.index)).toBeUndefined();
  });

  it('takes the config of an attestation for a blob', async () => {
    const image = source.add(REPOSITORY, '1.0.0', { platforms: ['linux/amd64', 'unknown/unknown'] });
    const attested: ImageSource = {
      tags: repository => source.tags(repository),
      blob: request => source.blob(request),
      manifest: async (request: SourceManifestRequest) => {
        const manifest = await source.manifest(request);
        const text = new TextDecoder().decode(manifest?.content).replace(/("platform":\{"os":"unknown")/, '"annotations":{"vnd.docker.reference.type":"attestation-manifest"},$1');

        return manifest && { ...manifest, content: new TextEncoder().encode(text) };
      },
    };
    const released = new ReleasedContent(attested, REPOSITORY, isVersion);

    expect(await released.find(String(image.configs['unknown/unknown']))).toMatchObject({ kind: 'blob' });
    expect(await released.find(String(image.configs['linux/amd64']))).toMatchObject({ kind: 'config' });
  });

  it('refuses content that does not match its digest, and manifests that are not JSON', async () => {
    const image = source.add(REPOSITORY, '1.0.0');
    await content.manifest('1.0.0');
    vi.spyOn(source, 'manifest').mockResolvedValue({ content: Buffer.from('{}'), mediaType: 'application/json' });
    await expect(content.manifest(image.index)).rejects.toMatchObject({ name: 'ImageSourceError', status: 502 });

    vi.spyOn(source, 'manifest').mockResolvedValue({ content: Buffer.from('<html>'), mediaType: 'text/html' });
    await expect(content.manifest('1.0.0')).rejects.toMatchObject({ name: 'ImageSourceError', status: 502 });
  });

  it('asks the source for nothing that is neither a tag nor a digest', async () => {
    const any = new ReleasedContent(source, REPOSITORY, () => Promise.resolve(true));
    const manifest = vi.spyOn(source, 'manifest');
    const tags = vi.spyOn(source, 'tags');

    expect(await Promise.all(['..', 'a%2fb', 'sha512:00', ''].flatMap(reference => [any.manifest(reference), any.find(reference)]))).toEqual(Array(8).fill(undefined));
    expect([...manifest.mock.calls, ...tags.mock.calls]).toEqual([]);
  });
});
