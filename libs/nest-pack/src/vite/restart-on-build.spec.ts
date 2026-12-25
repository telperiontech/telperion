import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { build } from 'vite';

import { restartOnBuild } from './restart-on-build';

/** Notes its start in a log and stays; a second one that starts while it runs notes that too */
const service = (version: number) => `import { appendFileSync } from 'node:fs';
import { createServer } from 'node:net';
const log = (text) => appendFileSync(process.env.SERVICE_LOG, text + '\\n');
createServer().on('error', () => log('port taken')).listen(Number(process.env.SERVICE_PORT), '127.0.0.1', () => log('started ${version}'));`;
const watcherOf = (result: Awaited<ReturnType<typeof build>>) => result as Extract<typeof result, { close(): Promise<void> }>;

describe('restartOnBuild', () => {
  it('runs the service after each build of a watcher, when the one before has ended', async () => {
    const root = mkdtempSync(join(tmpdir(), 'restart-on-build-'));
    const main = join(root, 'main.js');
    const log = join(root, 'service.log');
    const plugin = restartOnBuild({ entry: join(root, 'dist/main.js'), command: process.execPath });
    const lines = () => readFileSync(log, 'utf8').trim().split('\n');

    writeFileSync(join(root, 'package.json'), '{ "type": "module" }');
    writeFileSync(log, '');
    writeFileSync(main, service(1));
    vi.stubEnv('SERVICE_LOG', log);
    vi.stubEnv('SERVICE_PORT', '45917');

    const watcher = watcherOf(await build({ root, configFile: false, logLevel: 'silent', plugins: [plugin], build: { ssr: main, watch: {} } }));

    await vi.waitFor(() => expect(lines()).toEqual(['started 1']), 15_000);
    writeFileSync(main, service(2));
    await vi.waitFor(() => expect(lines()).toEqual(['started 1', 'started 2']), 15_000);

    await watcher.close();
    // The last service would outlive the test: a broken "service" takes its place and ends at once
    writeFileSync(join(root, 'dist/main.js'), '');
    await (plugin.closeBundle as (this: unknown) => Promise<void>).call({ warn: vi.fn() });
  }, 40_000);

  it('does nothing in a build without --watch', () => {
    const { apply } = restartOnBuild();
    const applies = (watch: object | null) => (apply as (config: object, env: object) => boolean)({ build: { watch } }, { command: 'build' });

    expect([applies({}), applies(null)]).toEqual([true, false]);
  });
});
