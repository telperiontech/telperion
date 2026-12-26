import { EventEmitter } from 'node:events';

/** `MessagePortMain` over Node's `MessagePort`: copies like the real one, and closes when the other end does */
class FakePortMain extends EventEmitter {
  constructor(private readonly port: MessagePort) {
    super();
  }

  start(): void {
    const port = this.port as unknown as EventEmitter;

    port.on('message', (data: unknown) => this.emit('message', { data }));
    port.on('close', () => this.emit('close'));
  }

  postMessage(message: unknown): void {
    this.port.postMessage(message);
  }

  close(): void {
    this.port.close();
  }
}

/** The page the preload script runs in; `null` when it has gone */
export const page: { frame: { origin: string } | null; ports: MessagePort[] } = { frame: null, ports: [] };

export const ipcMain = new EventEmitter();

export const ipcRenderer = {
  postMessage: (channel: string, _message: unknown, ports: MessagePort[]): void => {
    page.ports.push(...ports);
    ipcMain.emit(channel, { senderFrame: page.frame, ports: ports.map(port => new FakePortMain(port)) });
  },
};

export const contextBridge = {
  exposeInMainWorld: (key: string, api: unknown): void => {
    (globalThis as Record<string, unknown>)[key] = api;
  },
};
