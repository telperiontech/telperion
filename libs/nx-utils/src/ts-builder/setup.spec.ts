import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildExternalFn } from '../utils/resolve-externals';
import { normalizeEntry } from './entries';
import { resolveExternalIds } from './setup';

describe('setup', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'ts-builder-setup-'));
    await mkdir(join(root, 'libs/lib/src/sub'), { recursive: true });
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  describe('resolveExternalIds', () => {
    const base = { projectRoot: 'libs/lib', bundleDependencies: [] as string[] };

    it("reads 'auto' externals from the project package.json", async () => {
      await writeFile(
        join(root, 'libs/lib/package.json'),
        JSON.stringify({ dependencies: { lit: '*' }, peerDependencies: { rxjs: '*' }, devDependencies: { jest: '*' } }),
      );

      const ids = await resolveExternalIds({ ...base, workspaceRoot: root, external: 'auto' });

      expect(ids).toEqual(expect.arrayContaining(['lit', 'rxjs', 'tslib', 'fs', 'node:fs']));
      expect(ids).not.toContain('jest');
    });

    it('takes an explicit list as it is', async () => {
      expect(await resolveExternalIds({ ...base, workspaceRoot: root, external: ['a', 'b'] })).toEqual(['a', 'b']);
    });

    it('drops bundleDependencies from the externals', async () => {
      expect(
        await resolveExternalIds({ ...base, workspaceRoot: root, external: ['a', 'b'], bundleDependencies: ['a'] }),
      ).toEqual(['b']);
    });
  });

  describe('buildExternalFn', () => {
    const isExternal = buildExternalFn(['lit', '@scope/pkg']);

    it.each([
      ['lit', true],
      ['lit/decorators.js', true],
      ['@scope/pkg/sub', true],
      ['literal', false],
      ['./lit', false],
    ])('%s → %s', (id, expected) => {
      expect(isExternal(id)).toBe(expected);
    });
  });

  describe('normalizeEntry', () => {
    it('names a single path after its file', async () => {
      expect(await normalizeEntry('src/main.ts', 'libs/lib', root, 'src')).toEqual({ main: 'src/main.ts' });
    });

    it('names a list of paths after their files', async () => {
      expect(await normalizeEntry(['src/a.ts', 'src/b/c.mts'], 'libs/lib', root, 'src')).toEqual({
        a: 'src/a.ts',
        c: 'src/b/c.mts',
      });
    });

    it('keeps a name → path map', async () => {
      expect(await normalizeEntry({ 'x/index': 'src/x.ts' }, 'libs/lib', root, 'src')).toEqual({ 'x/index': 'src/x.ts' });
    });

    it("discovers every source module for 'auto', skipping specs and declarations", async () => {
      await Promise.all(
        ['src/index.ts', 'src/sub/thing.ts', 'src/index.spec.ts', 'src/types.d.ts'].map((f) =>
          writeFile(join(root, 'libs/lib', f), ''),
        ),
      );

      expect(await normalizeEntry('auto', 'libs/lib', root, 'src')).toEqual({
        index: 'src/index.ts',
        'sub/thing': 'src/sub/thing.ts',
      });
      expect(await normalizeEntry(undefined, 'libs/lib', root, 'src')).toEqual(
        await normalizeEntry('auto', 'libs/lib', root, 'src'),
      );
    });
  });
});
