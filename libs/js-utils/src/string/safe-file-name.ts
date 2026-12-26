/** Characters some system refuses in a file name, folder separators, control characters and halves of a character */
const REFUSED = /[<>:"/\\|?*\p{Cc}\p{Cs}]/gu;
/** Invisible marks that change the direction of text: `photo<U+202E>gpj.exe` reads as `photoexe.jpg` */
const DIRECTION_MARKS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;
/**
 * A name without the dots and spaces around it: Windows drops them at its end, and a dot at its start hides the file
 * elsewhere. One match of the whole name, as `[. ]+$` takes quadratic time on a long run of spaces inside a name.
 */
const TRIMMED = /^[. ]*(.*[^. ])?[. ]*$/s;
/** Before a name Windows keeps for a device, also when an extension follows it */
const DEVICE = /^(?=(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$))/i;
/** The extension: what follows the last dot, unless it is too long to be one */
const EXTENSION = /(?:\.[^.]{1,16})?$/u;

/**
 * Options of {@link safeFileName}
 */
export interface SafeFileNameOptions {
  /** The name when nothing of the given one is left; used as it is *(default `'file'`)* */
  fallback?: string;
  /**
   * Most bytes of the name in UTF-8. Most file systems take 255; the default leaves room for a ` (1)` or a `.part`
   * after it *(default `240`)*
   */
  maxBytes?: number;
}

/**
 * #### Safe File Name
 *
 * Makes a file name every system takes from a name that came from elsewhere: another device, an upload, a title.
 *
 * - The result does not depend on the system it runs on: Windows' rules apply everywhere, as a file may move later.
 * - Folder separators, the characters Windows refuses (`< > : " / \ | ? *`) and control characters become `_`.
 * - Invisible marks that change the direction of text are removed: they can make `.exe` look like `.jpg`.
 * - Dots and spaces at the start and the end are removed, so the file is not a hidden one: `.env` → `env`.
 * - A name Windows keeps for a device gets a `_` in front: `CON`, `nul.txt`, `COM1.log`, …
 * - A long name is shortened before its extension, never inside a character.
 *
 * It cleans one name; it does not check a path. Join the result to a folder you chose yourself.
 *
 * * * *
 * Example:
 * ```typescript
 * import { safeFileName } from "@telperion/js-utils/string";
 *
 * safeFileName('Q3: plan/draft.pdf');            // 'Q3_ plan_draft.pdf'
 * safeFileName('../../etc/passwd');              // '_.._etc_passwd'
 * safeFileName('con.txt');                       // '_con.txt'
 * safeFileName('...');                           // 'file'
 * safeFileName('', { fallback: 'untitled' });    // 'untitled'
 * safeFileName('holiday.jpeg', { maxBytes: 9 }); // 'holi.jpeg'
 * ```
 * * * *
 * @param name The name to clean, without a path: folders in it become part of the name
 * @param options The fallback and the longest name, see {@link SafeFileNameOptions}
 * @return A name that is safe to give to a file
 */
export function safeFileName(name: string, { fallback = 'file', maxBytes = 240 }: SafeFileNameOptions = {}): string {
  const cleaned = name.replace(DIRECTION_MARKS, '').replace(REFUSED, '_').replace(TRIMMED, '$1');
  // Shortened first, as that may leave a device's name (`console` → `con`), and again to make room for the `_`
  const marked = shorten(cleaned, maxBytes).replace(DEVICE, '_');

  return shorten(marked, maxBytes) || fallback;
}

/** The name in at most `maxBytes`, cut before its extension; an extension that leaves no room for a name is cut too */
function shorten(name: string, maxBytes: number): string {
  const [extension] = EXTENSION.exec(name)!;
  const stem = name.slice(0, name.length - extension.length);
  const short = fit(stem, maxBytes - new TextEncoder().encode(extension).length);

  return (short ? short + extension : fit(name, maxBytes)).replace(TRIMMED, '$1');
}

/** The start of the text that fits into `bytes`, in whole characters */
function fit(text: string, bytes: number): string {
  return text.slice(0, new TextEncoder().encodeInto(text, new Uint8Array(Math.max(0, bytes))).read);
}
