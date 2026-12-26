import type { Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { tryCatch } from '@telperion/js-utils/promise/try-catch';
import { flushStdio } from '@telperion/node-utils/stdio';

import type { CliCommand } from './cli-command';

/**
 * #### Run Service CLI
 *
 * Runs one command of a service's CLI (`node dist/cli.js <command> [args]`, in production inside the service's
 * container): starts the service's module without HTTP, runs the command named by the first argument, prints its
 * answer (or the error, exit code 1) and exits once all of it is written, also to a pipe. Without a known command it prints the command names.
 *
 * * * *
 * Example:
 * ```typescript
 * // cli.ts
 * import { runServiceCli } from '@telperion/nest-pack/cli';
 * import { SigningKeysCommand } from '@telperion/nest-pack/signing-keys';
 *
 * void runServiceCli(AppModule, { 'signing-keys': SigningKeysCommand.command });
 * ```
 *
 * @param module The service's root module
 * @param commands The commands by name
 * @param argv The arguments (default: the process's)
 */
export async function runServiceCli(
  module: Type<unknown>,
  commands: Readonly<Record<string, CliCommand>>,
  argv: readonly string[] = process.argv.slice(2),
): Promise<never> {
  const [name = '', ...args] = argv;
  const command = commands[name] ?? (() => Promise.reject(new Error(`Commands: ${Object.keys(commands).join(', ')}`)));
  const app = await NestFactory.createApplicationContext(module, { logger: ['error', 'warn'] });
  const [error, output] = await tryCatch(command(app, args));

  console[error ? 'error' : 'log'](error ? describeError(error) : output);
  await app.close();
  await flushStdio();

  return process.exit(error ? 1 : 0);
}
