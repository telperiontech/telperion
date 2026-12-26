/**
 * What the preload script gives the page, as a global named {@link electronChannel}
 *
 * Two functions and nothing else: Electron's `contextBridge` proxies functions and copies values, but drops
 * prototypes, so a client or an `Observable` cannot cross it.
 */
export interface ElectronBridge {
  /** Sends a message to the host */
  post(message: unknown): void;
  /** Adds a listener of the host's messages, for the life of the page */
  listen(listener: (message: unknown) => void): void;
}

/**
 * The IPC channel a page connects on, and the global its bridge is under
 *
 * @param name The name the preload script, the clients and the host share
 */
export function electronChannel(name: string): string {
  return `messenger-electron:${name}`;
}
