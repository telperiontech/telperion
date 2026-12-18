import { arrayize } from '@telperion/js-utils/array/arrayize';

import { platformScriptReplacer } from '../platform-runner/platform-script-replacer';
import { WatchExecutorSchema } from './schema';

/**
 * The commands with their platform variables replaced; without `platformVariables` there are none
 * to replace
 */
export function watchCommands({ command, platformVariables = { default: {} } }: Pick<WatchExecutorSchema, 'command' | 'platformVariables'>): string[] {
  return arrayize(command).map(script => platformScriptReplacer({ ...platformVariables, script }));
}
