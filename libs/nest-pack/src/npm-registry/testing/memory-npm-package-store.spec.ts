import { buffer } from 'node:stream/consumers';

import type { NpmVersion } from '../npm-package-store';
import { NpmVersionExistsError } from '../npm-package-store';
import { MemoryArtifactStorage } from './memory-artifact-storage';
import { MemoryNpmPackageStore } from './memory-npm-package-store';

const version = (value: string): NpmVersion => ({
  name: '@acme/sdk',
  version: value,
  manifest: {},
  shasum: 's',
  integrity: 'i',
  size: 1,
  storageKey: `npm/@acme/sdk/sdk-${value}.tgz`,
  publishedAt: new Date(0),
});

describe('MemoryNpmPackageStore', () => {
  it('keeps versions in order with their dist-tags', async () => {
    const store = new MemoryNpmPackageStore();

    await store.addVersion(version('1.0.0'), ['latest']);
    await store.addVersion(version('2.0.0-rc.1'), ['next']);
    await store.setDistTag('@acme/sdk', 'stable', '1.0.0');
    await store.removeDistTag('@acme/sdk', 'next');

    expect((await store.versions('@acme/sdk')).map(entry => entry.version)).toEqual(['1.0.0', '2.0.0-rc.1']);
    expect(await store.version('@acme/sdk', '2.0.0-rc.1')).toEqual(version('2.0.0-rc.1'));
    expect(await store.distTags('@acme/sdk')).toEqual({ latest: '1.0.0', stable: '1.0.0' });
    expect(await store.versions('@acme/other')).toEqual([]);
  });

  it('refuses a version that exists', async () => {
    const store = new MemoryNpmPackageStore();
    await store.addVersion(version('1.0.0'), ['latest']);

    await expect(store.addVersion(version('1.0.0'), ['next'])).rejects.toBeInstanceOf(NpmVersionExistsError);
    expect(await store.distTags('@acme/sdk')).toEqual({ latest: '1.0.0' });
  });
});

describe('MemoryArtifactStorage', () => {
  it('stores, reads and deletes files', async () => {
    const storage = new MemoryArtifactStorage();

    await storage.put('a.tgz', Buffer.from('a'));
    expect(await buffer(storage.createReadStream('a.tgz'))).toEqual(Buffer.from('a'));
    await storage.delete('a.tgz');
    expect(await storage.exists('a.tgz')).toBe(false);
  });

  it('is always writable', async () => {
    await expect(new MemoryArtifactStorage().checkWritable()).resolves.toBeUndefined();
  });
});
