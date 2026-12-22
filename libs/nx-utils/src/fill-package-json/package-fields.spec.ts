import {
  applyReleaseFields,
  cdnFields,
  inheritRootFields,
  resolveStarVersions,
  topLevelFields,
} from './package-fields';

describe('package fields', () => {
  describe('resolveStarVersions', () => {
    const root = { devDependencies: { a: '^1.0.0', b: '^1.0.0' }, dependencies: { b: '^2.0.0' } };

    it('takes * versions from the workspace, dependencies over devDependencies', () => {
      const { pkg, unresolved } = resolveStarVersions(
        { name: 'x', dependencies: { a: '*', b: '*', c: '~3.0.0' }, peerDependencies: { a: '*' } },
        root,
      );

      expect(pkg).toEqual({
        name: 'x',
        dependencies: { a: '^1.0.0', b: '^2.0.0', c: '~3.0.0' },
        peerDependencies: { a: '^1.0.0' },
      });
      expect(unresolved).toEqual([]);
    });

    it('keeps and reports what the workspace does not know', () => {
      const { pkg, unresolved } = resolveStarVersions({ dependencies: { missing: '*' } }, root);

      expect(pkg.dependencies).toEqual({ missing: '*' });
      expect(unresolved).toEqual(['missing in dependencies']);
    });

    it('keeps the key order of the package', () => {
      const { pkg } = resolveStarVersions({ name: 'x', dependencies: { a: '*' }, version: '1' }, root);

      expect(Object.keys(pkg)).toEqual(['name', 'dependencies', 'version']);
    });
  });

  it('inherits shared metadata the package does not set', () => {
    expect(
      inheritRootFields({ license: 'Apache-2.0' }, { license: 'MIT', homepage: 'https://example.com', private: true }),
    ).toEqual({ license: 'Apache-2.0', homepage: 'https://example.com' });
  });

  describe('applyReleaseFields', () => {
    beforeEach(() => void vi.stubEnv('PACKAGE_VERSION', ''));
    afterEach(() => void vi.unstubAllEnvs());

    it('takes the version from the option, then PACKAGE_VERSION, then the project', () => {
      const versionWith = (packageVersion?: string) => applyReleaseFields({ version: '0.0.0' }, { outputPath: '', packageVersion }).version;

      expect(versionWith()).toBe('0.0.0');
      vi.stubEnv('PACKAGE_VERSION', '2.0.0');
      expect(versionWith()).toBe('2.0.0');
      expect(versionWith('1.2.3')).toBe('1.2.3');
    });

    it('sets the version and defaults sideEffects to false', () => {
      expect(applyReleaseFields({ version: '0.0.0' }, { outputPath: '', packageVersion: '1.2.3' })).toEqual({
        version: '1.2.3',
        sideEffects: false,
      });
    });

    it('prefers the option over the project value for sideEffects', () => {
      expect(applyReleaseFields({ sideEffects: true }, { outputPath: '' }).sideEffects).toBe(true);
      expect(applyReleaseFields({ sideEffects: true }, { outputPath: '', sideEffects: ['*.css'] }).sideEffects).toEqual([
        '*.css',
      ]);
    });
  });

  describe('topLevelFields', () => {
    const exports = {
      '.': { types: { import: './index.d.ts', require: './index.d.cts' }, import: './index.js', require: './index.cjs' },
    };

    it('derives module, main, types and typings from the . export', () => {
      expect(JSON.parse(JSON.stringify(topLevelFields({ exports })))).toEqual({
        exports,
        module: './index.js',
        main: './index.cjs',
        types: './index.d.ts',
        typings: './index.d.ts',
      });
    });

    it('falls back to default for main and keeps fields the package sets', () => {
      const pkg = topLevelFields({ main: './custom.js', exports: { '.': { types: './a.d.ts', default: './a.js' } } });

      expect(pkg).toMatchObject({ main: './custom.js', types: './a.d.ts', typings: './a.d.ts' });
      expect(topLevelFields({ exports: { '.': { default: './a.js' } } }).main).toBe('./a.js');
    });

    it('leaves a package without a . export as it is', () => {
      expect(JSON.parse(JSON.stringify(topLevelFields({ name: 'x' })))).toEqual({ name: 'x' });
    });
  });

  describe('cdnFields', () => {
    it('sets unpkg and jsdelivr from a path', () => {
      expect(cdnFields({}, 'iife/lib.js')).toMatchObject({ unpkg: './iife/lib.js', jsdelivr: './iife/lib.js' });
    });

    it('sets browser only when the package has none', () => {
      expect(cdnFields({}, { browser: './b.js' }).browser).toBe('./b.js');
      expect(cdnFields({ browser: './own.js' }, { browser: './b.js' }).browser).toBe('./own.js');
    });

    it('adds nothing without a cdn option', () => {
      expect(JSON.parse(JSON.stringify(cdnFields({ name: 'x' }, undefined)))).toEqual({ name: 'x' });
    });
  });
});
