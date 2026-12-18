import { filter, firstValueFrom, lastValueFrom, share, tap, toArray } from 'rxjs';

import { ProcessExitError } from './process-exit-error';
import { ProcessTree } from './process-tree';
import { runProcess } from './run-process';
import { spawnLines } from './spawn-lines';

/** Runs a script in this Node binary, so the tests need no shell */
// `--no-warnings`: the test runner may pass NODE_OPTIONS that make the child print warnings to stderr.
const node = (script: string): [string, string[]] => [process.execPath, ['--no-warnings', '-e', script]];
const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);

    return true;
  } catch (error) {
    // EPERM: the process exists, but this one may not signal it
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};
const waitFor = async (predicate: () => boolean, ms = 5_000): Promise<void> => {
  const end = Date.now() + ms;

  while (!predicate() && Date.now() < end) {
    await new Promise(resolve => setTimeout(resolve, 20));
  }

  expect(predicate()).toBe(true);
};

describe('spawnLines', () => {
  it('should emit the lines of stdout and stderr and complete on exit code 0', async () => {
    const lines = await lastValueFrom(
      spawnLines(...node(`process.stdout.write('a\\r\\nb\\n'); process.stderr.write('oops\\n'); process.stdout.write('last')`)).pipe(toArray()),
    );

    expect(lines.filter(line => line.stream === 'stdout').map(line => line.text)).toEqual(['a', 'b', 'last']);
    expect(lines.filter(line => line.stream === 'stderr').map(line => line.text)).toEqual(['oops']);
  });

  it('should error with a ProcessExitError for another exit code, after the lines', async () => {
    const [command, args] = node(`console.log('before'); process.exit(3)`);
    const seen: string[] = [];
    const error = await lastValueFrom(spawnLines(command, args).pipe(tap(line => seen.push(line.text)))).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ProcessExitError);
    expect(error).toMatchObject({ exitCode: 3, signal: null, command, args });
    expect(seen).toEqual(['before']);
  });

  it("should error with Node's error when the command cannot start", async () => {
    await expect(lastValueFrom(spawnLines('telperion-command-that-does-not-exist'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('should start one process per subscription, only on subscription', async () => {
    const lines$ = spawnLines(...node(`console.log(String(process.pid))`));
    const [first, second] = await Promise.all([lastValueFrom(lines$), lastValueFrom(lines$)]);

    expect(first.text).not.toBe(second.text);
  });

  it('should kill the process on unsubscribe', async () => {
    const lines$ = spawnLines(...node(`console.log(String(process.pid)); setInterval(() => {}, 1000)`)).pipe(share());
    const subscription = lines$.subscribe();
    const pid = Number((await firstValueFrom(lines$)).text);

    expect(isAlive(pid)).toBe(true);
    subscription.unsubscribe();
    await waitFor(() => !isAlive(pid));
  });

  it('should end the processes the child started on unsubscribe, with ProcessTree.spawnOptions', async () => {
    // Stands in for a shell: a parent that runs the real program as its own child
    const parent = `const c = require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }); console.log(String(c.pid)); setInterval(() => {}, 1000)`;
    const [command, args] = node(parent);
    const lines$ = spawnLines(command, args, ProcessTree.spawnOptions).pipe(share());
    const subscription = lines$.subscribe();
    const grandchild = Number((await firstValueFrom(lines$)).text);

    expect(isAlive(grandchild)).toBe(true);
    subscription.unsubscribe();
    await waitFor(() => !isAlive(grandchild));
  });

  it('should end the process and error with an AbortError when the signal aborts', async () => {
    const controller = new AbortController();
    const lines$ = spawnLines(...node(`console.log(String(process.pid)); setInterval(() => {}, 1000)`), { signal: controller.signal }).pipe(share());
    const done = lastValueFrom(lines$);
    const pid = Number((await firstValueFrom(lines$)).text);

    controller.abort();

    await expect(done).rejects.toMatchObject({ name: 'AbortError' });
    await waitFor(() => !isAlive(pid));
  });

  it('should let a caller wait for a ready line while the process keeps running', async () => {
    const server$ = spawnLines(...node(`console.log('booting'); setTimeout(() => console.log('ready'), 50); setTimeout(() => console.log('serving'), 100)`)).pipe(share());
    const all = lastValueFrom(server$.pipe(toArray()));

    await expect(firstValueFrom(server$.pipe(filter(line => line.text === 'ready')))).resolves.toEqual({ stream: 'stdout', text: 'ready' });
    await expect(all.then(lines => lines.map(line => line.text))).resolves.toEqual(['booting', 'ready', 'serving']);
  });

  it('should pass spawn options such as cwd and env', async () => {
    const { stdout } = await runProcess(...node(`console.log(process.env.GREETING, process.cwd())`), { cwd: __dirname, env: { ...process.env, GREETING: 'hi' } });

    expect(stdout).toBe(`hi ${__dirname}`);
  });
});

describe('runProcess', () => {
  it('should resolve with stdout and stderr joined by line breaks', async () => {
    await expect(runProcess(...node(`console.log('one'); console.log('two'); console.error('warn')`))).resolves.toEqual({
      stdout: 'one\ntwo',
      stderr: 'warn',
    });
  });

  it('should resolve with empty output for a silent process', async () => {
    await expect(runProcess(...node(''))).resolves.toEqual({ stdout: '', stderr: '' });
  });

  it('should reject with a ProcessExitError for another exit code', async () => {
    await expect(runProcess(...node('process.exit(2)'))).rejects.toMatchObject({ name: 'ProcessExitError', exitCode: 2 });
  });
});

describe('ProcessExitError', () => {
  it('should describe the command and how it ended', () => {
    expect(new ProcessExitError('git', ['diff', '--quiet'], 1, null).message).toBe('git diff --quiet exited with code 1');
    expect(new ProcessExitError('node', ['server.js'], null, 'SIGTERM').message).toBe('node server.js was ended by SIGTERM');
  });
});
