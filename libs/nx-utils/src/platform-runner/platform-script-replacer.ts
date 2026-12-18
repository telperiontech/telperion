import { replaceAliases } from '../utils/replace-aliases';
import { PlatformRunnerExecutorSchema } from './schema';

/**
 * Replaces every `<<name>>` in the script with the alias of the platform, or the default alias
 *
 * @param platform The platform whose aliases override the defaults; the current one by default
 */
export function platformScriptReplacer({ script, default: defaults, ...platforms }: PlatformRunnerExecutorSchema, platform: NodeJS.Platform = process.platform): string {
  return replaceAliases(script, { ...defaults, ...platforms[platform as keyof typeof platforms] });
}
