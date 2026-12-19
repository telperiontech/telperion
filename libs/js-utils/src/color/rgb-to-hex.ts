import type { Rgb } from './hex-to-rgb';

/**
 * The `#rrggbb` hex of a colour's red, green and blue channels
 *
 * Each channel is rounded and kept within `0`–`255`; the reverse of {@link hexToRgb}.
 *
 * #### Example
 * ```typescript
 * import { rgbToHex } from "@telperion/js-utils/color";
 *
 * rgbToHex([15, 118, 110]); // '#0f766e'
 * rgbToHex([255.4, -3, 127.5]); // '#ff0080'
 * ```
 *
 * @param rgb - The channels, each `0`–`255`
 * @returns The colour as lowercase `#rrggbb`
 */
export function rgbToHex(rgb: Rgb): string {
  return `#${rgb.map(channel => Math.min(255, Math.max(0, Math.round(channel))).toString(16).padStart(2, '0')).join('')}`;
}
