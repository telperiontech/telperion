import { processFamilies, processStats } from './process-families';

describe('processFamilies', () => {
  it('reports the given stats under the official client names', () => {
    expect(processFamilies({ cpuSeconds: 1.5, residentBytes: 2048, heapUsedBytes: 1024, startTimeSeconds: 1_700_000_000 })).toBe(
      '# HELP process_cpu_seconds_total Total user and system CPU time spent in seconds.\n# TYPE process_cpu_seconds_total counter\nprocess_cpu_seconds_total 1.5\n' +
        '# HELP process_resident_memory_bytes Resident memory size in bytes.\n# TYPE process_resident_memory_bytes gauge\nprocess_resident_memory_bytes 2048\n' +
        '# HELP process_start_time_seconds Start time of the process since unix epoch in seconds.\n# TYPE process_start_time_seconds gauge\nprocess_start_time_seconds 1700000000\n' +
        '# HELP nodejs_heap_used_bytes Process heap size used from Node.js in bytes.\n# TYPE nodejs_heap_used_bytes gauge\nnodejs_heap_used_bytes 1024\n',
    );
  });

  it('reads this process by default', () => {
    const stats = processStats();
    expect(stats.cpuSeconds).toBeGreaterThan(0);
    expect(stats.residentBytes).toBeGreaterThan(stats.heapUsedBytes);
    expect(stats.startTimeSeconds).toBeLessThanOrEqual(Date.now() / 1000);
    expect(processFamilies()).toMatch(/^process_resident_memory_bytes \d+$/m);
  });
});
