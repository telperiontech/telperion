import { ExecutorContext } from '@nx/devkit';
import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import executor from './executor';
import { platformScriptReplacer } from './platform-script-replacer';

vi.setConfig({ testTimeout: 20_000 });

const context = { root: '', cwd: process.cwd(), isVerbose: false } as ExecutorContext;

describe('PlatformRunner Executor', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'nx-utils-platform-runner-'));
  });

  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("runs the script with the current platform's aliases over the defaults", async () => {
    const file = join(dir, 'out.txt').replace(/\\/g, '/');
    const result = await executor(
      {
        script: `node -e "require('fs').writeFileSync('${file}', '<<name>>:<<shared>>:<<name>>')"`,
        default: { name: 'default', shared: 1 },
        [process.platform]: { name: 'platform' },
      },
      context,
    );

    expect(result).toEqual({ success: true });
    expect(await readFile(file, 'utf-8')).toBe('platform:1:platform');
  });

  it('does not count stderr output as a failure', async () => {
    await expect(executor({ script: `node -e "console.error('just a warning')"`, default: {} }, context)).resolves.toEqual({ success: true });
  });

  it('fails on a non-zero exit code', async () => {
    await expect(executor({ script: 'node -e "process.exit(<<code>>)"', default: { code: 2 } }, context)).resolves.toEqual({ success: false });
  });
});

describe('platformScriptReplacer', () => {
  it('replaces every occurrence and keeps unknown aliases', () => {
    expect(platformScriptReplacer({ script: '<<a>> <<a>> <<b>> <<c>>', default: { a: 'x', b: true }, linux: { b: 'linux' }, win32: { b: 'win' } }, 'linux')).toBe(
      'x x linux <<c>>',
    );
    expect(platformScriptReplacer({ script: '<<b>>', default: { b: 'default' }, linux: { b: 'linux' } }, 'darwin')).toBe('default');
  });
});
