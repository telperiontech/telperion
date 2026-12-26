/** The part of Node's `EventEmitter` the transport uses of Electron's objects */
export interface ElectronEmitter {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addListener(event: string | symbol, listener: (...args: any[]) => void): this;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  removeListener(event: string | symbol, listener: (...args: any[]) => void): this;
}

/**
 * A `BrowserWindow`, a `WebContentsView`, or anything else with Electron's `webContents`. Written out, so that a page
 * does not need Electron's types.
 */
export interface ElectronWindow {
  webContents: ElectronEmitter & { ipc: ElectronEmitter };
}

/** Options in the main process: the window to talk to */
export interface ElectronWindowOptions {
  /** The window whose page is the other side */
  window: ElectronWindow;
  /**
   * The origin of the app's page, e.g. `app://my-app`, compared as a whole. When the window shows a page of another
   * origin, that page gets an error for every request it sends, and neither requests nor events.
   */
  origin: string;
  /** The channel's name, as given to `exposeMessenger` *(default: the name it uses without one)* */
  name?: string;
}

/** Options in a page: its other side is always the main process */
export interface ElectronPageOptions {
  /** The channel's name, as given to `exposeMessenger` *(default: the name it uses without one)* */
  name?: string;
  window?: undefined;
  origin?: undefined;
}

/**
 * Options of `ElectronMessageClient`, `ElectronMessageHost` and `ElectronMessageService`: with a `window` in the main
 * process, without one in a page
 */
export type ElectronOptions = ElectronWindowOptions | ElectronPageOptions;
