import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const LENGTH = 1_000_000;
const MODULE = pathToFileURL(join(__dirname, 'flush-stdio.ts')).href;
/** Runs a script in a child process of its own, with stdout and stderr through pipes, `flushStdio` imported */
const run = (script: string) =>
  promisify(execFile)(
    process.execPath,
    ['--no-warnings', '--experimental-strip-types', '--input-type=module', '-e', `import { flushStdio } from '${MODULE}'; ${script}`],
    { maxBuffer: 4 * LENGTH },
  );

describe('flushStdio', () => {
  it('lets output longer than the pipe buffer through before the process exits', async () => {
    const { stdout, stderr } = await run(
      `console.log('o'.repeat(${LENGTH})); console.error('e'.repeat(${LENGTH})); await flushStdio(); process.exit(0);`,
    );

    // Lengths, so a failure does not print a megabyte
    expect([stdout.length, stderr.length]).toEqual([LENGTH + 1, LENGTH + 1]);
  });

  it('resolves when nothing was written', async () => {
    await expect(run('await flushStdio(); process.exit(0);')).resolves.toEqual({ stdout: '', stderr: '' });
  });
});
