/** The JSON shapes of the admin API (internal/api, internal/machines). */

export type Presence = 'online' | 'offline' | 'waiting';
export type Power = 'ac' | 'battery' | 'unknown';

export interface Machine {
  name: string;
  /** `waiting`: the server has just started and has not heard from it yet. */
  presence: Presence;
  /** When it came online; only while it is. */
  since?: string;
  /** Absent when it never reported. */
  lastReport?: string;
  /** Only while online. */
  power?: Power;
  busy: number;
  capacity: number;
  /** The agent's version. */
  version?: string;
}

/** One message of GET /api/events: the whole state, sent at once and after every change. */
export interface Now {
  machines: Machine[];
}

/** GET /api/version. */
export interface ServerInfo {
  version: string;
  /** The machines are made up. */
  demo: boolean;
}
