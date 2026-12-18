## Spawn Lines
Runs a command and emits every line of its stdout and stderr as `{ stream, text }`, as an Observable (`rxjs` 7). Completes when the process exits with code `0`; errors with a `ProcessExitError` (`exitCode`, `signal`, `command`, `args`) for another code or a signal, with Node's error when the command cannot start (`ENOENT`), and with an `AbortError` when `signal` aborts. The process starts on subscription, one per subscriber; unsubscribing kills it with `killSignal` (default `SIGTERM`).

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
| `killSignal` | `'SIGTERM'` | Signal for unsubscribe, abort and `timeout` |
| `cwd`, `env`, `shell`, `timeout`, … | | Node's `spawn` options (all but `stdio`) |

With `shell: true` the kill reaches the shell, which on Windows does not end its children: run the program itself where you can.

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
