import type { Injector, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { mediaDevices } from '@telperion/dom-utils/media/media-devices';
import { fromAbortable } from '@telperion/rx-utils/from-abortable';

/**
 * Options of {@link mediaDevicesSignal}
 */
export interface MediaDevicesSignalOptions {
  /**
   * Injector to create the signal outside an injection context
   */
  injector?: Injector;
}

/**
 * The media devices (cameras, microphones, speakers) as a signal: `[]` at first, then the current list,
 * updated on every `devicechange`. Listening stops when the injection context is destroyed.
 *
 * Before the user grants a permission, browsers report devices without ids or labels.
 *
 * ```ts
 * import { mediaDevicesSignal } from '@telperion/ng-pack/media';
 *
 * export class DeviceService {
 *   readonly devices = mediaDevicesSignal();
 *   readonly cameras = computed(() => this.devices().filter(device => device.kind === 'videoinput'));
 * }
 * ```
 *
 * @param options The injector, outside an injection context
 * @returns A signal of the device list
 */
export function mediaDevicesSignal({ injector }: MediaDevicesSignalOptions = {}): Signal<MediaDeviceInfo[]> {
  return toSignal(fromAbortable(signal => mediaDevices({ signal })), { initialValue: [], injector });
}
