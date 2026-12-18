import { Input } from './schema';

/**
 * One resized copy of an image
 */
export interface ResizeTarget {
  readonly width: number;
  readonly height: number;
  /** The output file name; `{name}` and `{ext}` stand for the source's name and extension */
  readonly name: string;
}

type ResizeOption = NonNullable<Input['resize']>;

/**
 * Lifts every form of the `resize` option into one list of targets: `40` is `{ "40x40": "{name}.{ext}" }`,
 * `[80, 60]` is `{ "80x60": "{name}.{ext}" }`, and no option is no target
 */
export function resizeTargets(resize: ResizeOption | undefined): ResizeTarget[] {
  return Object.entries(sizeNames(resize ?? {})).map(([size, name]) => {
    const [width, height = width] = size.split('x').map(Number);

    return { width, height, name };
  });
}

/** The option as sizes (`"<width>x<height>"`, or one number for a square) and their file names */
function sizeNames(resize: ResizeOption): Readonly<Record<string, string>> {
  return isSizeNames(resize) ? resize : { [[resize].flat().join('x')]: '{name}.{ext}' };
}

function isSizeNames(resize: ResizeOption): resize is Record<string, string> {
  return typeof resize === 'object' && !Array.isArray(resize);
}
