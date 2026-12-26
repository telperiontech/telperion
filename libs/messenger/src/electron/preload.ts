import { contextBridge, ipcRenderer } from 'electron';

import { type ElectronBridge, electronChannel } from './bridge';

/**
 * Lets the clients of the page reach the `ElectronMessageHost` named `name`. Call it in the window's preload script,
 * once per name; the page gets no other access to Electron.
 *
 * It works in a sandboxed preload script with context isolation (Electron's defaults). Such a script cannot load
 * files, so bundle it into one, with `electron` left out of the bundle.
 *
 * Each page connects with a `MessagePort` of its own when its preload script runs, so create the host before the
 * window loads the page. The port closes with the page, also when it is reloaded or crashes.
 *
 * ```typescript
 * // preload.ts
 * import { exposeMessenger } from '@telperion/messenger/electron/preload';
 *
 * exposeMessenger('files');
 * ```
 *
 * @param name The name of the clients and the host
 */
export function exposeMessenger(name: string): void {
  const { port1, port2 } = new MessageChannel();
  const channel = electronChannel(name);
  const bridge: ElectronBridge = {
    post: message => port1.postMessage(message),
    listen: listener => port1.addEventListener('message', ({ data }) => listener(data)),
  };

  port1.start();
  ipcRenderer.postMessage(channel, null, [port2]);
  contextBridge.exposeInMainWorld(channel, bridge);
}
