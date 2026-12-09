import { Directive, effect, ElementRef, inject, input } from '@angular/core';
import { IframeAutoSizeHost, type IframeSizeApply } from '@telperion/dom-utils/iframe/auto-size';

/**
 * Sizes its `<iframe>` to the content of the framed page, where an `IframeAutoSizeClient`
 * (or {@link IframeAutoSizeClientDirective}) reports it on the same channel.
 *
 * By default the size goes to the `--iframe-width` and `--iframe-height` CSS variables of the frame;
 * style the frame with them. Listening restarts when the channel or `apply` changes, and stops with the directive.
 *
 * ```html
 * <iframe src="https://auth.example.com/login" tngIframeAutoSize="auth"></iframe>
 * ```
 *
 * ```css
 * iframe { width: var(--iframe-width, 100%); height: var(--iframe-height, 0); }
 * ```
 */
@Directive({
  selector: 'iframe[tngIframeAutoSize]',
  exportAs: 'tngIframeAutoSize',
})
export class IframeAutoSizeDirective {
  /**
   * Messenger channel; empty for the default channel of `@telperion/messenger/iframe`
   */
  readonly channel = input<string | undefined>(undefined, { alias: 'tngIframeAutoSize' });

  /**
   * Applies a size to the frame instead of the CSS variables
   */
  readonly tngIframeAutoSizeApply = input<IframeSizeApply | undefined>(undefined);

  constructor() {
    const frame = inject<ElementRef<HTMLIFrameElement>>(ElementRef).nativeElement;

    effect(onCleanup => {
      const host = new IframeAutoSizeHost(frame, { channel: this.channel() || undefined, apply: this.tngIframeAutoSizeApply() });

      onCleanup(() => host.terminate());
    });
  }
}
