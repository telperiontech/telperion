import { elementSize } from '@telperion/dom-utils/element/element-size';
import { IframeMessageClient, Request } from '@telperion/messenger/iframe';
import { from, type Observable } from 'rxjs';

import { IFRAME_SIZE_MESSAGE, type IframeSize } from './iframe-size';

/**
 * Options of {@link IframeAutoSizeClient}
 */
export interface IframeAutoSizeClientOptions {
  /**
   * Messenger channel; the host must use the same
   *
   * @default the default channel of `@telperion/messenger/iframe`
   */
  channel?: string;

  /**
   * Stops measuring when aborted
   */
  signal?: AbortSignal;

  /**
   * Which box of the element to measure
   *
   * @default 'border-box'
   */
  box?: ResizeObserverBoxOptions;
}

/**
 * The framed side of iframe auto-sizing: measures an element of the framed page and reports every
 * size to the parent window, where an {@link IframeAutoSizeHost} applies it to the `<iframe>`.
 *
 * Measures with `elementSize` (a `ResizeObserver`): the current size first, then every change,
 * until `signal` aborts. Sends with `@telperion/messenger`, so the host side may be any
 * `IframeMessageHost` listening on {@link IFRAME_SIZE_MESSAGE}.
 *
 * Without an element it measures nothing, and only forwards sizes passed to {@link setSize},
 * e.g. in a frame that relays the size of a nested frame to its own parent.
 *
 * ```ts
 * import { IframeAutoSizeClient } from '@telperion/dom-utils/iframe/auto-size';
 *
 * // In the framed page
 * new IframeAutoSizeClient(document.querySelector('main')!, { channel: 'auth' });
 * ```
 *
 * Requires `@telperion/messenger` and `rxjs` in your project.
 */
export class IframeAutoSizeClient extends IframeMessageClient {
  /**
   * @param element The element whose size the frame should get; none to only relay sizes with {@link setSize}
   * @param options Channel, the signal that stops measuring, and the box to measure
   */
  constructor(element?: Element, { channel, signal, box }: IframeAutoSizeClientOptions = {}) {
    super(channel);

    if (element) {
      from(elementSize(element, { signal, box })).subscribe(size => this.setSize(size));
    }
  }

  /**
   * Reports a size to the parent window; sent at once, without subscribing
   *
   * @param _size Width and height in CSS pixels
   * @returns The host's response, which completes once the size is applied
   */
  @Request(IFRAME_SIZE_MESSAGE)
  setSize(_size: IframeSize): Observable<void> {
    return null!;
  }
}
