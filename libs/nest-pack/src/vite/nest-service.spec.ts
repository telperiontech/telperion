import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { build, type InlineConfig } from 'vite';

import { nestService, type NestServiceOptions } from './nest-service';

const FILES = {
  'package.json': '{ "type": "module" }',
  'src/shared.ts': `import { lib } from '@shop/lib';\nimport express from 'express';\nexport const shared = [lib, express];`,
  'src/main.ts': `import { shared } from './shared';\nconsole.log('main', shared);`,
  'src/cli.ts': `import { shared } from './shared';\nconsole.log('cli', shared);`,
  'node_modules/express/package.json': '{ "name": "express", "type": "module", "exports": "./index.js" }',
  'node_modules/express/index.js': 'export default 1;',
  'node_modules/@shop/lib/package.json': '{ "name": "@shop/lib", "type": "module", "exports": "./index.ts" }',
  'node_modules/@shop/lib/index.ts': `export const lib: string = 'from the library';`,
};
const buildService = async (options?: NestServiceOptions, config: InlineConfig = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'nest-service-'));

  Object.entries(FILES).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
  await build({ root, configFile: false, logLevel: 'silent', plugins: [nestService(options)], ...config });

  return { files: readdirSync(join(root, 'dist')).sort(), read: (file: string) => readFileSync(join(root, 'dist', file), 'utf8') };
};

describe('nestService', () => {
  it('builds src/main.ts, with the named packages built in and the others imported', async () => {
    const { files, read } = await buildService({ bundle: [/^@shop\//] });

    expect(files).toEqual(['main.js', 'main.js.map']);
    expect(read('main.js')).toContain('from the library');
    expect(read('main.js')).toMatch(/from ["']express["']/);
  });

  it('puts the code that entries share beside them, without hashes', async () => {
    const { files, read } = await buildService({ entries: { main: 'src/main.ts', cli: 'src/cli.ts' }, bundle: ['@shop/lib'] });

    expect(files.filter((file) => file.endsWith('.js'))).toEqual(['cli.js', 'main.js', 'shared.js']);
    expect(read('cli.js')).toContain('./shared.js');
  });

  it('leaves what the config sets', async () => {
    const { files } = await buildService({ bundle: [/^@shop\//] }, { build: { sourcemap: false } });

    expect(files).toEqual(['main.js']);
  });
});
