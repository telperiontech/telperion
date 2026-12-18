import { Stats } from 'fs';
import { copyFile, cp, readFile, stat, writeFile } from 'fs/promises';
import { basename, join, parse } from 'path';
import { logger } from '@nx/devkit';
import sharp = require('sharp');
import { ensureDirectory } from '@telperion/node-utils';

import { ResizeTarget } from './resize-targets';

/**
 * One file or directory the copy executor copies, with what it does to it on the way
 */
export interface CopyJob {
  /** The absolute path of the file or directory */
  readonly source: string;
  /** The absolute path of the directory it is copied into */
  readonly output: string;
  /** Replacements in the file's text, in order; their values have their `#{NAME}` references resolved */
  readonly replacements: readonly (readonly [RegExp, string])[];
  /** Resized copies of the image */
  readonly resize: readonly ResizeTarget[];
}

type CopyKind = 'directory' | 'replace' | 'resize' | 'file';

/**
 * Copies the job's source into its output directory
 */
export class CopyJobRunner {
  /** What a source is copied as: the first rule that applies wins */
  static readonly #kinds: readonly (readonly [CopyKind, (job: CopyJob, stats: Stats) => boolean])[] = [
    ['directory', (_job, stats) => stats.isDirectory()],
    ['replace', job => job.replacements.length > 0],
    ['resize', job => job.resize.length > 0],
    ['file', () => true],
  ];

  static readonly #copiers: Readonly<Record<CopyKind, (job: CopyJob) => Promise<unknown>>> = {
    directory: ({ source, output }) => cp(source, join(output, basename(source)), { recursive: true }),
    file: ({ source, output }) => copyFile(source, join(output, basename(source))),
    replace: async ({ source, output, replacements }) => {
      const content = await readFile(source, 'utf-8');

      await writeFile(
        join(output, basename(source)),
        replacements.reduce((text, [find, value]) => text.replace(find, value), content),
        'utf-8',
      );
    },
    resize: ({ source, output, resize }) => {
      const { name, ext } = parse(source);

      return Promise.all(
        resize.map(target =>
          sharp(source)
            .resize(target.width, target.height)
            .toFile(join(output, target.name.replace('{name}', name).replace('{ext}', ext.slice(1)))),
        ),
      );
    },
  };

  /** Copies `job`; rejects when the source can't be read or written */
  static async run(job: CopyJob): Promise<void> {
    const [stats] = await Promise.all([stat(job.source), ensureDirectory(job.output)]);
    const [kind] = CopyJobRunner.#kinds.find(([, applies]) => applies(job, stats))!;

    await CopyJobRunner.#copiers[kind](job);
    logger.log(`Copied ${job.source} to ${job.output}`);
  }

  /** Whether a change of `path` concerns the job: the source itself, or a file inside a source directory */
  static concerns(job: CopyJob, path: string): boolean {
    return path === job.source || path.startsWith(join(job.source, '/'));
  }
}
