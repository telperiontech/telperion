import { EventEmitter } from 'node:events';

/** `MessagePortMain` over Node's `MessagePort`: copies like the real one, and closes when the other end does */
class FakePortMain extends EventEmitter {
  constructor(private readonly port: MessagePort) {
    super();
    (port as unknown as EventEmitter).on('close', () => this.emit('close'));
  }

  start(): void {
    (this.port as unknown as EventEmitter).on('message', (data: unknown) => this.emit('message', { data }));
  }

  postMessage(message: unknown): void {
    this.port.postMessage(message);
  }

  close(): void {
    this.port.close();
  }
}

/** A window, with the `webContents` the transport uses */
export class FakeWindow {
  readonly webContents = Object.assign(new EventEmitter(), { ipc: new EventEmitter() });

  close(): void {
    this.webContents.emit('destroyed');
  }
}

/** The frame a preload script runs in: `null` when its page has gone since */
export type FakeFrame = { origin: string; parent: unknown } | null;

/** Where the next preload script runs, and the page ends of the ports made so far */
export const page: { window: FakeWindow; frame: FakeFrame; ports: MessagePort[] } = { window: new FakeWindow(), frame: null, ports: [] };

export const ipcRenderer = {
  postMessage: (channel: string, _message: unknown, ports: MessagePort[]): void => {
    page.ports.push(...ports);
    page.window.webContents.ipc.emit(channel, { senderFrame: page.frame, ports: ports.map(port => new FakePortMain(port)) });
  },
};

export const contextBridge = {
  exposeInMainWorld: (key: string, api: unknown): void => {
    (globalThis as Record<string, unknown>)[key] = api;
  },
};
