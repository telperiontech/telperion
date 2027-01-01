import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';

import { FilesystemArtifactStorage } from './filesystem-artifact-storage';

describe('FilesystemArtifactStorage', () => {
  let root: string;
  let storage: FilesystemArtifactStorage;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'artifacts-'));
    storage = new FilesystemArtifactStorage(join(root, 'registry'));
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it('stores, reads, replaces and deletes files', async () => {
    await storage.put('npm/@acme/sdk/sdk-1.0.0.tgz', Buffer.from('one'));
    await storage.put('npm/@acme/sdk/sdk-1.0.0.tgz', Buffer.from('two'));

    expect(await storage.exists('npm/@acme/sdk/sdk-1.0.0.tgz')).toBe(true);
    expect(await buffer(storage.createReadStream('npm/@acme/sdk/sdk-1.0.0.tgz'))).toEqual(Buffer.from('two'));
    expect(await readdir(join(root, 'registry', 'npm', '@acme', 'sdk'))).toEqual(['sdk-1.0.0.tgz']);

    await storage.delete('npm/@acme/sdk/sdk-1.0.0.tgz');
    await storage.delete('npm/@acme/sdk/sdk-1.0.0.tgz');
    expect(await storage.exists('npm/@acme/sdk/sdk-1.0.0.tgz')).toBe(false);
  });

  it('stores a stream and reads a part of it', async () => {
    await storage.putStream('maven/sdk.aar', Readable.from([Buffer.from('con'), Buffer.from('tent')]));

    expect(await buffer(storage.createRangeReadStream('maven/sdk.aar', { start: 2, end: 4 }))).toEqual(Buffer.from('nte'));
    await expect(storage.putStream('../sdk.aar', Readable.from([]))).rejects.toThrow('Invalid artifact key');
  });

  it('keeps the old file, and nothing else, when a stream fails', async () => {
    const failing = Readable.from(
      (function* () {
        yield Buffer.from('new');

        throw new Error('connection lost');
      })(),
    );
    await storage.put('maven/sdk.aar', Buffer.from('old'));

    await expect(storage.putStream('maven/sdk.aar', failing)).rejects.toThrow('connection lost');
    expect(await buffer(storage.createReadStream('maven/sdk.aar'))).toEqual(Buffer.from('old'));
    expect(await readdir(join(root, 'registry', 'maven'))).toEqual(['sdk.aar']);
  });

  it('says a folder is no file', async () => {
    await storage.put('npm/a/b.tgz', Buffer.from('x'));

    expect(await storage.exists('npm/a')).toBe(false);
    expect(await storage.exists('npm/missing.tgz')).toBe(false);
  });

  it.each(['', '../x', 'npm/../../x', '/etc/passwd', 'C:/x', 'npm\\x', 'npm//x', 'npm/./x'])('refuses the key %j', async key => {
    await expect(storage.put(key, Buffer.from('x'))).rejects.toThrow('Invalid artifact key');
    expect(() => storage.createReadStream(key)).toThrow('Invalid artifact key');
  });

  it('creates the root to check it is writable', async () => {
    await expect(storage.checkWritable()).resolves.toBeUndefined();
    expect(await readdir(root)).toEqual(['registry']);
  });
});
