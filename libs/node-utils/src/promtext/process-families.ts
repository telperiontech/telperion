import { performance } from 'node:perf_hooks';

import { family } from './family';

/** What the process uses, as {@link processFamilies} reports it */
export interface ProcessStats {
  /** User and system CPU time, in seconds */
  cpuSeconds: number;
  /** Resident set size, in bytes */
  residentBytes: number;
  /** V8 heap in use, in bytes */
  heapUsedBytes: number;
  /** Start of the process, in seconds since the epoch */
  startTimeSeconds: number;
}

/**
 * Reads this process's CPU time, memory and start time
 */
export function processStats(): ProcessStats {
  const cpu = process.cpuUsage();
  const memory = process.memoryUsage();

  return {
    cpuSeconds: (cpu.user + cpu.system) / 1e6,
    residentBytes: memory.rss,
    heapUsedBytes: memory.heapUsed,
    startTimeSeconds: Math.floor(performance.timeOrigin / 1000),
  };
}

/**
 * The default process families, under the names of the official Prometheus clients so dashboards for
 * them work: `process_cpu_seconds_total`, `process_resident_memory_bytes`, `process_start_time_seconds`
 * and `nodejs_heap_used_bytes`
 *
 * ```typescript
 * import { family, processFamilies } from '@telperion/node-utils/promtext';
 *
 * const body = [family({ ... }), processFamilies()].join('');
 * ```
 *
 * @param stats The numbers to report; read now by default
 */
export function processFamilies(stats: ProcessStats = processStats()): string {
  return [
    family({ name: 'process_cpu_seconds_total', type: 'counter', help: 'Total user and system CPU time spent in seconds.', samples: [{ value: stats.cpuSeconds }] }),
    family({ name: 'process_resident_memory_bytes', type: 'gauge', help: 'Resident memory size in bytes.', samples: [{ value: stats.residentBytes }] }),
    family({
      name: 'process_start_time_seconds',
      type: 'gauge',
      help: 'Start time of the process since unix epoch in seconds.',
      samples: [{ value: stats.startTimeSeconds }],
    }),
    family({ name: 'nodejs_heap_used_bytes', type: 'gauge', help: 'Process heap size used from Node.js in bytes.', samples: [{ value: stats.heapUsedBytes }] }),
  ].join('');
}
