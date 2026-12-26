import { contextBridge, ipcRenderer } from 'electron';

import { DEFAULT_CHANNEL_NAME, type ElectronBridge, electronChannel } from './channel';

/**
 * Lets the page and the main process reach each other. Call it in the window's preload script, once per channel name;
 * the page gets no other access to Electron.
 *
 * It works in a sandboxed preload script with context isolation (Electron's defaults). Such a script cannot load
 * files, so bundle it into one, with `electron` left out of the bundle.
 *
 * Each page connects with a `MessagePort` of its own when its preload script runs. The port closes with the page, also
 * when it is reloaded or crashes.
 *
 * ```typescript
 * // preload.ts
 * import { exposeMessenger } from '@telperion/messenger/electron/preload';
 *
 * exposeMessenger();
 * ```
 *
 * @param name The channel's name, for an app with more than one
 */
export function exposeMessenger(name = DEFAULT_CHANNEL_NAME): void {
  const { port1, port2 } = new MessageChannel();
  const channel = electronChannel(name);
  const bridge: ElectronBridge = {
    post: message => port1.postMessage(message),
    listen: listener => {
      port1.addEventListener('message', ({ data }) => listener(data));
      // Until here messages wait in the port, so none is lost while the page's own scripts load
      port1.start();
    },
  };

  ipcRenderer.postMessage(channel, null, [port2]);
  contextBridge.exposeInMainWorld(channel, bridge);
}
