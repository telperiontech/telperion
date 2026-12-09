import { asyncMap } from '@telperion/js-utils/array/async-map';

import type { CliCommand } from '../cli/cli-command';

import { SigningKeys, type SigningKeyStatus } from './signing-keys';

/**
 * `signing-keys list` shows the service's keys and their states; `signing-keys rotate` adds a successor that signs
 * after `SigningKeySchedule.LEAD`, `signing-keys rotate --now` one that signs at once. Running instances pick up the
 * change right away (Postgres `NOTIFY`).
 */
export class SigningKeysCommand {
  static readonly USAGE = 'signing-keys list | signing-keys rotate [--now]';

  /** The command for a service CLI (`runServiceCli`). */
  static readonly command: CliCommand = (app, args) => SigningKeysCommand.run(app.get(SigningKeys), args);

  /** Runs the command and answers the text to print. */
  static async run(keys: SigningKeys, args: readonly string[]): Promise<string> {
    const [action] = args;
    const actions: Record<string, () => Promise<SigningKeyStatus[]>> = {
      list: () => keys.status(),
      rotate: async () => [await keys.rotate(args.includes('--now'))],
    };
    const run = actions[action ?? ''] ?? (() => Promise.reject(new Error(`Usage: ${SigningKeysCommand.USAGE}`)));

    return (await asyncMap(run(), SigningKeysCommand.describe)).join('\n');
  }

  /** One line per key, e.g. `idp-2026-12-06-q3mX0v7a  #2  current  signs since 2026-12-06T10:00:00.000Z`. */
  static describe(key: SigningKeyStatus): string {
    const when: Record<SigningKeyStatus['state'], string> = {
      pending: `signs from ${key.activatesAt.toISOString()}`,
      current: `signs since ${key.activatesAt.toISOString()}`,
      retired: `retired ${key.retiresAt?.toISOString()}, published until ${key.publishedUntil?.toISOString()}`,
      expired: `expired ${key.publishedUntil?.toISOString()}, deleted at the next reload`,
    };

    return `${key.kid}  #${key.generation}  ${key.state}  ${when[key.state]}`;
  }
}
