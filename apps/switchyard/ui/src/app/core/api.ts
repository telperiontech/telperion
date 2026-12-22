/** The JSON shapes of the admin API (internal/api, internal/machines). */
import { Page } from '@telperion/ng-pack/pagination';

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
  /** Absent when no GitHub account is configured. */
  jobs?: JobsNow;
}

export interface JobsNow {
  github: GitHubSource[];
  /** The longest first, without the jobs of `runner-route` itself. */
  running: Job[];
  /** The longest wait first. */
  queued: Job[];
  /** Grows with every job that ends. */
  finished: number;
}

/** How reading one GitHub account goes. */
export interface GitHubSource {
  owner: string;
  repos: number;
  /** When GitHub last answered; absent if it never did. */
  read?: string;
  /** Why nothing can be read at the moment. */
  problem?: string;
  /** Repos that cannot be read although others can. */
  failing: { repo: string; problem: string }[];
  /** While old runs are still looked up: the day that reached so far. */
  history?: string;
}

export interface Job {
  id: number;
  repo: string;
  workflow: string;
  name: string;
  branch: string;
  labels: string[];
  /** Absent before a runner took the job. */
  runner?: string;
  /** A machine's name, `hosted`, `unknown`, or `''` for a job that never got a runner. */
  place: string;
  /** Only when it is over. */
  conclusion?: string;
  created: string;
  started?: string;
  completed?: string;
  url: string;
}

/** GET /api/jobs. */
export type JobPage = Page<Job>;

/** GET /api/jobs/filters. */
export interface JobFilters {
  repos: string[];
  /** The machines, then `hosted` and `unknown`. */
  machines: string[];
}

/** GET /api/version. */
export interface ServerInfo {
  version: string;
  /** The machines are made up. */
  demo: boolean;
  /** Whether it reads jobs from GitHub. */
  jobs: boolean;
}
