import { elementLanguage } from '@telperion/dom-utils/element/element-language';
import { colorScheme } from '@telperion/dom-utils/style/color-scheme';
import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';
import { filter, from, fromEvent, type MonoTypeOperatorFunction, takeUntil } from 'rxjs';

import type { MfeNavigation, MfeProps } from './contract';

/** What the shell gives for one mount, before it is made the remote's own */
export interface MountSource {
  /** The element around the box of the remote */
  readonly host: HTMLElement;
  readonly basePath: string;
  readonly navigation: MfeNavigation;
  readonly setTitle: (title: string) => void;
  /** Whether the remote is a part of a page that is not its own */
  readonly part: boolean;
}

/**
 * The shell's side of the contract for one mount: it holds for as long as the remote is there. One that is gone neither
 * navigates nor names the page, and its streams end.
 *
 * @param box The element of the remote
 * @param signal Aborts when the remote is gone
 */
export function mountProps(box: HTMLElement, { host, basePath, navigation, setTitle, part }: MountSource, signal: AbortSignal): Omit<MfeProps, 'context'> {
  const whileMounted = <T>(): MonoTypeOperatorFunction<T> => takeUntil(fromEvent(signal, 'abort'));
  // A part has no pages of its own, so every address is as good for it as another
  const pages = part ? '/' : basePath;

  return {
    basePath,
    navigation: {
      url$: from(navigation.url$).pipe(filter(url => isBelow(url, pages)), whileMounted()),
      navigate: async (url, options) => !signal.aborted && navigation.navigate(url, options),
    },
    setTitle: title => (signal.aborted || part ? undefined : setTitle(title)),
    // Beside the box, whose content is the remote's alone: a framework may clear it
    theme$: colorScheme(host).pipe(whileMounted()),
    language$: elementLanguage(box).pipe(whileMounted()),
  };
}

/** The slash on both sides keeps `/calendars` out of `/calendar`; both are written as the address bar has them */
function isBelow(url: string, basePath: string): boolean {
  const [path, base] = [url, basePath].map(address => new URL(address, 'http://base.invalid').pathname);

  return `${withoutTrailingSlash(path)}/`.startsWith(`${withoutTrailingSlash(base)}/`);
}
