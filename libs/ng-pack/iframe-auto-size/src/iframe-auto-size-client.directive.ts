import { Directive, effect, ElementRef, inject, input } from '@angular/core';
import { IframeAutoSizeClient } from '@telperion/dom-utils/iframe/auto-size';

/**
 * In a framed page: reports the size of its element to the parent window, where an `IframeAutoSizeHost`
 * (or {@link IframeAutoSizeDirective}) on the same channel sizes the `<iframe>`.
 *
 * Measuring restarts when the channel or box changes, and stops with the directive.
 *
 * ```html
 * <section tngIframeAutoSizeClient="auth">…</section>
 * ```
 */
@Directive({
  selector: '[tngIframeAutoSizeClient]',
  exportAs: 'tngIframeAutoSizeClient',
})
export class IframeAutoSizeClientDirective {
  /**
   * Messenger channel; empty for the default channel of `@telperion/messenger/iframe`
   */
  readonly channel = input<string | undefined>(undefined, { alias: 'tngIframeAutoSizeClient' });

  /**
   * Which box of the element to measure
   */
  readonly tngIframeAutoSizeBox = input<ResizeObserverBoxOptions>('border-box');

  constructor() {
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;

    effect(onCleanup => {
      const measuring = new AbortController();

      new IframeAutoSizeClient(element, { channel: this.channel() || undefined, box: this.tngIframeAutoSizeBox(), signal: measuring.signal });
      onCleanup(() => measuring.abort());
    });
  }
}
