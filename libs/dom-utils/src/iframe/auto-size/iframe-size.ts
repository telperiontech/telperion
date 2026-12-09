import type { ElementSize } from '@telperion/dom-utils/element/element-size';

/**
 * The size an {@link IframeAutoSizeClient} reports to its {@link IframeAutoSizeHost}, in CSS pixels
 */
export type IframeSize = ElementSize;

/**
 * Message path the client and the host of iframe auto-sizing use; the same as older hand-written
 * `@Request('SET_SIZE')` / `@Listen('SET_SIZE')` pairs, so either side can be migrated alone
 */
export const IFRAME_SIZE_MESSAGE = 'SET_SIZE';
