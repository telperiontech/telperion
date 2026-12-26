## Spawn Lines
Runs a command and emits every line of its stdout and stderr as `{ stream, text }`, as an Observable (`rxjs` 7). Completes when the process exits with code `0`; errors with a `ProcessExitError` (`exitCode`, `signal`, `command`, `args`) for another code or a signal, with Node's error when the command cannot start (`ENOENT`), and with an `AbortError` when `signal` aborts. The process starts on subscription, one per subscriber; unsubscribing or aborting ends it together with the processes it started (see Process Tree below).

Line prefixes, readiness and sequential or parallel runs are RxJS composition:

```typescript
import { spawnLines } from '@telperion/node-utils/child-process';
import { concat, filter, firstValueFrom, from, map, merge, mergeMap, share } from 'rxjs';

// Prefix the lines of each app, all at once
merge(...apps.map(app => spawnLines('pnpm', ['nx', 'build', app]).pipe(map(line => `[${app}] ${line.text}`))))
  .subscribe(text => console.log(text));

// At most two at a time, or one after another
from(apps).pipe(mergeMap(app => spawnLines('pnpm', ['nx', 'build', app]), 2));
concat(spawnLines('pnpm', ['lint']), spawnLines('pnpm', ['test']));

// Wait until a server is ready while it keeps running and logging
const server = spawnLines('node', ['server.js'], { cwd, env, signal }).pipe(share());
server.subscribe(line => console.log(line.text));
await firstValueFrom(server.pipe(filter(line => /listening on/.test(line.text))));
```

| Option | Default | Description |
| --- | --- | --- |
| `stdin` | `'ignore'` | `'inherit'` hands the child this terminal's input |
| `signal` | | Kills the process and errors with an `AbortError` when aborted |
| `killSignal` | `'SIGTERM'` | Signal for unsubscribe, abort and `timeout` (outside Windows) |
| `cwd`, `env`, `shell`, `timeout`, … | | Node's `spawn` options (all but `stdio`) |

With `shell: true` the program runs as a child of the shell. On Windows unsubscribe and abort end the whole tree anyway; elsewhere spread `ProcessTree.spawnOptions` into the options, so the signal reaches the shell's process group:

```typescript
import { ProcessTree, spawnLines } from '@telperion/node-utils/child-process';

spawnLines('pnpm nx build api && pnpm nx serve api', [], { shell: true, ...ProcessTree.spawnOptions });
```

## Process Tree
`ProcessTree.kill(child, signal?)` ends a child process together with every process it started, which `child.kill()` does not reach (a shell's program, a dev server's workers). `spawnLines` uses it on unsubscribe and abort. On Windows `taskkill /T /F` terminates the whole tree (Windows has no signals). Elsewhere the signal (default `SIGTERM`) goes to the child's process group when the child leads one, and to the child alone otherwise; `ProcessTree.spawnOptions` (`detached: true` outside Windows, `windowsHide: true` on Windows) makes the child lead its group. A child in its own group no longer gets Ctrl+C from the terminal: end it on `interrupted()`.

```typescript
import { spawn } from 'node:child_process';
import { ProcessTree } from '@telperion/node-utils/child-process';

const child = spawn('pnpm nx serve api', { shell: true, ...ProcessTree.spawnOptions });

ProcessTree.kill(child); // the shell, pnpm, nx and the server
```

## Run Process
The promise counterpart: resolves with `{ stdout, stderr }` (lines joined with `\n`) once the process exits with code `0`, rejects as `spawnLines` errors. A promisified `exec` without a shell or an output size limit.

```typescript
import { ProcessExitError, runProcess } from '@telperion/node-utils/child-process';

const { stdout } = await runProcess('git', ['rev-parse', 'HEAD']);

const changed = await runProcess('git', ['diff', '--quiet']).then(
  () => false,
  (error: unknown) => (error instanceof ProcessExitError && error.exitCode === 1 ? true : Promise.reject(error)),
);
```

## Terminal Symbols
Status markers for console output: `✓ ✗ ⚠ ℹ` where the terminal renders Unicode, `[OK] [FAIL] [WARN] [INFO]` otherwise, so the classic Windows console shows no `Γ£ô` mojibake. `supportsUnicode()` decides: always outside Windows; on Windows with a UTF-8 code page (`OutputEncoding`) or in Windows Terminal (`WT_SESSION`). `FORCE_ASCII=1` or `NO_UNICODE=1` turn Unicode off and `FORCE_UNICODE=1` on, before any other check.

```typescript
import { supportsUnicode, terminalSymbols } from '@telperion/node-utils/terminal';

const { ok, fail, warn, info } = terminalSymbols();

console.log(`${ok} built 12 files`);

terminalSymbols({ platform: 'win32', env: {} }); // ASCII_SYMBOLS: environment and platform default to this process
supportsUnicode(); // boolean
```

## Flush Stdio
`flushStdio()` resolves once everything written to stdout and stderr so far has been handed over. Await it before `process.exit()`: on Linux writes to a pipe are asynchronous, and `process.exit()` drops what is still queued, so output beyond the pipe's buffer (about 64 KB) is cut off without an error. It never rejects, also when the reader closed the pipe early (`my-cli | head`), and it waits for a slow reader.

```typescript
import { flushStdio } from '@telperion/node-utils/stdio';

console.log(report);
await flushStdio();
process.exit(0);
```

## Interrupted
`interrupted(signals?)` emits the signal once when this process is asked to stop (`SIGINT` for Ctrl+C and `SIGTERM` by default), then completes. End long-running work on it with `takeUntil`, so its `finalize` steps (closing watchers, ending child processes) run before the process exits. While it is subscribed the signals no longer end the process by themselves; the process exits once nothing else keeps it running.

```typescript
import { interrupted } from '@telperion/node-utils/signals';
import { lastValueFrom, takeUntil } from 'rxjs';

await lastValueFrom(server$.pipe(takeUntil(interrupted())), { defaultValue: undefined });

interrupted(['SIGINT', 'SIGTERM', 'SIGHUP']); // the signals that count
```

## Watch Files
`watchFiles(globs, handle, { cwd, debounce })` watches files (with `glob-watcher`) and runs `handle` with the absolute path of every file that is added or changed, as an Observable of what the runs emit. Changes of one file run one at a time: a change during the file's previous run waits for it, and a burst within `debounce` (default 100 ms; editors that save through a temporary file) is one run. Different files run independently. The watcher starts on subscription and closes on unsubscribe.

```typescript
import { interrupted } from '@telperion/node-utils/signals';
import { watchFiles } from '@telperion/node-utils/watch';
import { copyFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { takeUntil } from 'rxjs';

watchFiles(['assets/*.svg'], path => copyFile(path, join('dist', basename(path))), { cwd: projectRoot })
  .pipe(takeUntil(interrupted()))
  .subscribe();
```
