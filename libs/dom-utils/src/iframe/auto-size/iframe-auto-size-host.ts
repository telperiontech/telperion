import { IframeMessageHost, Listen } from '@telperion/messenger/iframe';

import { IFRAME_SIZE_MESSAGE, type IframeSize } from './iframe-size';

/**
 * The frame an {@link IframeAutoSizeHost} sizes: the element, a promise of it, or a function returning either
 * (e.g. for a frame that exists only after the constructor ran)
 */
export type IframeAutoSizeFrame = HTMLIFrameElement | Promise<HTMLIFrameElement> | (() => HTMLIFrameElement | Promise<HTMLIFrameElement>);

/**
 * Applies a reported size to the frame
 */
export type IframeSizeApply = (size: IframeSize, frame: HTMLIFrameElement) => void;

/**
 * Options of {@link IframeAutoSizeHost}
 */
export interface IframeAutoSizeHostOptions {
  /**
   * Messenger channel; the client must use the same
   *
   * @default the default channel of `@telperion/messenger/iframe`
   */
  channel?: string;

  /**
   * Applies a size to the frame
   *
   * @default {@link IframeAutoSizeHost.cssVariables}: sets `--iframe-width` and `--iframe-height`
   */
  apply?: IframeSizeApply;
}

/**
 * The parent side of iframe auto-sizing: receives the sizes an {@link IframeAutoSizeClient} in the frame
 * reports, and applies them to the `<iframe>`.
 *
 * By default it sets the `--iframe-width` and `--iframe-height` CSS variables on the frame, so the page's
 * CSS decides how to use them (e.g. `height: var(--iframe-height)`, with limits or transitions of its own).
 * Pass `apply` to size it in another way, or to relay the size further up (see the example).
 * Only messages from this frame's window are answered.
 *
 * ```ts
 * import { IframeAutoSizeHost } from '@telperion/dom-utils/iframe/auto-size';
 *
 * const host = new IframeAutoSizeHost(document.querySelector('iframe')!, { channel: 'auth' });
 * host.terminate(); // stops listening
 *
 * // A frame relaying the size of its nested frame to its own parent
 * const parent = new IframeAutoSizeClient(undefined, { channel: 'outer' });
 * new IframeAutoSizeHost(nestedFrame, { channel: 'auth', apply: size => parent.setSize(size) });
 * ```
 *
 * ```css
 * iframe { width: var(--iframe-width, 100%); height: var(--iframe-height, 0); }
 * ```
 *
 * Requires `@telperion/messenger` and `rxjs` in your project.
 */
export class IframeAutoSizeHost extends IframeMessageHost {
  /**
   * The default `apply`: writes the size to the `--iframe-width` and `--iframe-height` CSS variables of the frame
   */
  static readonly cssVariables: IframeSizeApply = ({ width, height }, frame) => {
    frame.style.setProperty('--iframe-width', `${width}px`);
    frame.style.setProperty('--iframe-height', `${height}px`);
  };

  readonly #frame: () => Promise<HTMLIFrameElement>;
  readonly #apply: IframeSizeApply;

  /**
   * @param frame The `<iframe>` to size, or a promise or function of it
   * @param options Channel, and how to apply a size
   */
  constructor(frame: IframeAutoSizeFrame, { channel, apply = IframeAutoSizeHost.cssVariables }: IframeAutoSizeHostOptions = {}) {
    super(channel, frame);

    this.#frame = () => Promise.resolve(typeof frame === 'function' ? frame() : frame);
    this.#apply = apply;
  }

  /**
   * Applies a size reported by the frame
   *
   * @param size Width and height in CSS pixels
   * @returns Resolves without a value once applied: whatever `apply` returns (e.g. the Observable of a relaying
   * `setSize`) would become the response body, which `postMessage` cannot clone
   */
  @Listen(IFRAME_SIZE_MESSAGE)
  resize(size: IframeSize): Promise<void> {
    return this.#frame().then(frame => void this.#apply(size, frame));
  }
}
