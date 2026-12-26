import { mixin } from '@telperion/js-utils/class/mixin';

import { ElectronMessageClient } from './message-client';
import { ElectronMessageHost } from './message-host';
import { ElectronOptions } from './options';

/**
 * An {@link ElectronMessageClient} and an {@link ElectronMessageHost} in one: sends and answers requests on the same
 * channel. Create it with the `window` in the main process, and without options in the page.
 *
 * ```typescript
 * class App extends ElectronMessageService {
 *   @Request('theme', { single: true })
 *   theme(): Promise<string> {
 *     return null!;
 *   }
 *
 *   @Listen('read')
 *   read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
 *     return readRange(range);
 *   }
 * }
 *
 * const app = new App({ window, origin: 'app://my-app' }); // in the main process
 * ```
 */
export class ElectronMessageService extends mixin(ElectronMessageHost, ElectronMessageClient) {
  /**
   * @param options The window in the main process, nothing in a page; and the channel's name, see {@link ElectronOptions}
   */
  constructor(options?: ElectronOptions) {
    super([options], [options]);
  }
}
