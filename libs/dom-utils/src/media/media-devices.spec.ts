// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mediaDevices } from './media-devices';

const flush = () => new Promise<void>(resolve => setTimeout(resolve));
const camera = { deviceId: 'cam', kind: 'videoinput' } as MediaDeviceInfo;
const microphone = { deviceId: 'mic', kind: 'audioinput' } as MediaDeviceInfo;

/** `navigator.mediaDevices` with a device list the test sets */
class FakeMediaDevices extends EventTarget {
  devices: MediaDeviceInfo[] = [camera];
  readonly enumerateDevices = vi.fn(() => Promise.resolve([...this.devices]));

  change(devices: MediaDeviceInfo[]): void {
    this.devices = devices;
    this.dispatchEvent(new Event('devicechange'));
  }
}

describe('mediaDevices', () => {
  let fake: FakeMediaDevices;

  beforeEach(() => {
    fake = new FakeMediaDevices();
    vi.stubGlobal('navigator', { mediaDevices: fake });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('yields the current devices first, then the devices after each change', async () => {
    const devices = mediaDevices();

    expect((await devices.next()).value).toEqual([camera]);

    fake.change([camera, microphone]);
    expect((await devices.next()).value).toEqual([camera, microphone]);
    await devices.return();
  });

  it('reads once for changes that arrive while the loop is busy', async () => {
    const devices = mediaDevices();

    await devices.next();
    fake.change([microphone]);
    fake.change([camera, microphone]);

    expect((await devices.next()).value).toEqual([camera, microphone]);
    expect(fake.enumerateDevices).toHaveBeenCalledTimes(2);
    await devices.return();
  });

  it('ends a pending next() at once when the signal aborts, and stops listening', async () => {
    const controller = new AbortController();
    const devices = mediaDevices({ signal: controller.signal });

    await devices.next();

    const pending = devices.next();

    controller.abort();
    await expect(pending).resolves.toEqual({ done: true, value: undefined });

    fake.change([microphone]);
    await flush();
    expect(fake.enumerateDevices).toHaveBeenCalledTimes(1);
  });

  it('ends while the devices are read when the signal aborts', async () => {
    const controller = new AbortController();

    fake.enumerateDevices.mockReturnValueOnce(new Promise(() => undefined));

    const pending = mediaDevices({ signal: controller.signal }).next();

    await flush();
    controller.abort();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
  });

  it('ends a pending next() on return()', async () => {
    const devices = mediaDevices();

    await devices.next();

    const pending = devices.next();

    await devices.return();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
  });

  it('stops listening on break', async () => {
    const remove = vi.spyOn(fake, 'addEventListener');

    for await (const _ of mediaDevices()) {
      break;
    }

    expect((remove.mock.calls[0]?.[2] as AddEventListenerOptions).signal?.aborted).toBe(true);
  });
});
