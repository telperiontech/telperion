import { Injectable, Module } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import { runServiceCli } from './run-service-cli';

@Injectable()
class Greeter {
  greet(name: string): string {
    return `Hello, ${name}`;
  }
}

@Module({ providers: [Greeter] })
class AppModule {}

describe('runServiceCli', () => {
  let exit: MockInstance<[code?: string | number | null], never>;
  let log: MockInstance;
  let error: MockInstance;
  const commands = {
    greet: async (app: { get: (token: typeof Greeter) => Greeter }, args: readonly string[]) => app.get(Greeter).greet(args[0] ?? 'nobody'),
    fail: () => Promise.reject(new Error('Boom')),
  };

  beforeEach(() => {
    exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should run the named command against the application context and exit with 0', async () => {
    await runServiceCli(AppModule, commands, ['greet', 'Ada']);

    expect(log).toHaveBeenCalledWith('Hello, Ada');
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('should print a failing command error and exit with 1', async () => {
    await runServiceCli(AppModule, commands, ['fail']);

    expect(error).toHaveBeenCalledWith(expect.stringContaining('Boom'));
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('should list the commands for an unknown one', async () => {
    await runServiceCli(AppModule, commands, ['nope']);

    expect(error).toHaveBeenCalledWith(expect.stringContaining('Commands: greet, fail'));
    expect(exit).toHaveBeenCalledWith(1);
  });
});
