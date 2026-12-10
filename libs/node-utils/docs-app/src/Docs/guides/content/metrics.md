Writes metrics in the [Prometheus text exposition format](https://prometheus.io/docs/instrumenting/exposition_formats/) 0.0.4 without a client library: you keep the numbers (e.g. in a reducer's state) and render them when `/metrics` is scraped. The Node counterpart of go-kit's `promtext`.

```typescript
import { CONTENT_TYPE, family, histogram, processFamilies } from '@telperion/node-utils/promtext';

@Get('metrics')
@Header('Content-Type', CONTENT_TYPE)
@Header('Cache-Control', 'no-store')
metrics(): string {
  return [
    family({ name: 'relay_sockets', type: 'gauge', help: 'Sockets in rooms.', samples: [{ value: state.sockets }] }),
    family({
      name: 'relay_closes_total',
      type: 'counter',
      help: 'Sockets closed, by close code.',
      samples: Object.entries(state.closes).map(([code, value]) => ({ labels: { code }, value })),
    }),
    histogram({ name: 'relay_frame_bytes', help: 'Size of received frames.', series: [{ buckets: [[256, 120], [1024, 180]], sum: 61_440, count: 183 }] }),
    processFamilies(),
  ].join('');
}
```

```text
# HELP relay_sockets Sockets in rooms.
# TYPE relay_sockets gauge
relay_sockets 42
# HELP relay_closes_total Sockets closed, by close code.
# TYPE relay_closes_total counter
relay_closes_total{code="4001"} 3
...
```

| Export | Writes |
| --- | --- |
| `family({ name, type, help, samples })` | A `counter`, `gauge` or `untyped` family: HELP, TYPE and one line per `{ labels?, value }` |
| `summary({ name, help, series })` | A summary: per series `{ labels?, quantiles: [[0.5, v], …], sum, count }` the `quantile` samples, `_sum` and `_count` |
| `histogram({ name, help, series })` | A histogram: per series `{ labels?, buckets: [[le, cumulativeCount], …], sum, count }` the `_bucket` samples (the `+Inf` bucket is added), `_sum` and `_count` |
| `processFamilies(stats?)` | `process_cpu_seconds_total`, `process_resident_memory_bytes`, `process_start_time_seconds`, `nodejs_heap_used_bytes` (names of the official clients); `processStats()` reads them |
| `header(name, type, help)`, `sample(name, value, labels?)`, `labels(values)`, `quote(value)`, `escapeHelp(help)`, `formatValue(value)` | The parts, as go-kit's `Header`, `Sample`, `Labels` and `Quote` |
| `CONTENT_TYPE` | `text/plain; version=0.0.4; charset=utf-8` |

- HELP text escapes backslash and newline; label values escape backslash, double quote and newline. Values write `+Inf`, `-Inf` and `NaN` as Prometheus reads them
- Metric names must match `[a-zA-Z_:][a-zA-Z0-9_:]*` and label names `[a-zA-Z_][a-zA-Z0-9_]*` (not starting with `__`); `le` and `quantile` are set by the writer. Anything else throws a `PromtextNameError` when rendered, instead of failing the whole scrape in Prometheus
- Keep label values bounded (codes, results, routes): every distinct set is a series of its own

To guard `/metrics` with a bearer token, see `createBearerTokenGuard` of [`@telperion/nest-pack/auth`](/nest-pack/guides/bearer-token).

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a small app that calls node-utils unchanged: its `/metrics` renders a relay's state with `family` and `histogram`, and a second route renders a label name Prometheus would refuse.

<!-- demo: metrics -->

## Event Loop Delay
The event-loop delay of the process per window, as an Observable (`rxjs` 7). Each subscription enables a `monitorEventLoopDelay` histogram, emits the percentiles, `max` and `mean` in seconds when a window ends and resets it, so every emission covers its own window; unsubscribing disables the histogram. The sampling resolution is subtracted, so an idle loop reads about 0.

```typescript
import { eventLoopDelay } from '@telperion/node-utils/event-loop';
import { family } from '@telperion/node-utils/promtext';
import { map, shareReplay } from 'rxjs';

const lag$ = eventLoopDelay({ window: 10_000 }).pipe(shareReplay(1)); // { p50, p99, max, mean }

lag$.pipe(map(({ p50, p99, max }) =>
  family({
    name: 'event_loop_lag_seconds',
    type: 'gauge',
    help: 'Event-loop delay over the last 10 s window.',
    samples: [
      { labels: { quantile: '0.5' }, value: p50 },
      { labels: { quantile: '0.99' }, value: p99 },
      { labels: { quantile: '1' }, value: max },
    ],
  }),
));

eventLoopDelay({ percentiles: [90, 99.9] }); // emits { p90, 'p99.9', max, mean }
```

| Option | Default | Description |
| --- | --- | --- |
| `window` | `10_000` | Length of a window in milliseconds; one emission per window |
| `resolution` | `10` | Sampling interval of the histogram in milliseconds, subtracted from every value |
| `percentiles` | `[50, 99]` | Percentiles to report, each as `p<percentile>` |

Every subscriber gets a histogram of its own: share the Observable to read it in several places.
