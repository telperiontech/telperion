## One command per run

`runServiceCli(AppModule, commands)` runs one command of a service's CLI (`node dist/cli.js <command> [args]`, e.g. inside the service's container): it starts the module without HTTP, runs the command named by the first argument, prints its answer (or the error, with exit code 1) and exits once all of it is written, so long output through a pipe arrives complete. A `CliCommand` receives the application context and the remaining arguments and answers the text to print.

```typescript
import { type CliCommand, runServiceCli } from '@telperion/nest-pack/cli';

const users: CliCommand = async (app, [email]) => JSON.stringify(await app.get(UsersService).byEmail(email));

void runServiceCli(AppModule, { users });
```

The [signing keys](./signing-keys#rotating-from-the-cli) ship such a command, `SigningKeysCommand.command`.
