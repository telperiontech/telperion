/** The channel's name when none is given: for an app that has one */
export const DEFAULT_CHANNEL_NAME = 'MessengerElectronChannelDefault';

/**
 * What the preload script gives the page, as a global named {@link electronChannel}
 *
 * Two functions and nothing else: Electron's `contextBridge` proxies functions and copies values, but drops
 * prototypes, so a client or an `Observable` cannot cross it.
 */
export interface ElectronBridge {
  /** Sends a message to the main process */
  post(message: unknown): void;
  /** Calls `listener` with the main process's messages, also with those that came before the first listener */
  listen(listener: (message: unknown) => void): void;
}

/**
 * The IPC channel a page connects on, and the global its bridge is under
 *
 * @param name The name the preload script and both sides share
 */
export function electronChannel(name: string): string {
  return `messenger-electron:${name}`;
}
