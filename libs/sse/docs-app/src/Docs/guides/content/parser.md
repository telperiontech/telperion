## An RxJS operator

`EventStreamParser.parse()` turns decoded text chunks of a `text/event-stream` body into what the stream says, as the HTML standard describes it. The client uses it, and you can too, e.g. on a body you fetched yourself or one that arrives some other way.

```ts
import { EventStreamParser } from '@telperion/sse/parser';
import { filter, from, map } from 'rxjs';

from(response.body.pipeThrough(new TextDecoderStream()))
  .pipe(
    EventStreamParser.parse(),
    filter(item => item.type === 'event'),
    map(item => item.event),
  )
  .subscribe(event => console.log(event.data));
```

## What it emits

| Item | When |
| --- | --- |
| `{ type: 'event', event }` | An event was dispatched: `{ type, data, id }` |
| `{ type: 'retry', retry }` | A `retry` field set the reconnection time |
| `{ type: 'id', id }` | The last event ID changed in a block without `data` |

`parse(lastEventId)` starts from a given last event ID, which later events carry over until an `id` field changes it.

## Spec details it handles

- Chunks may split lines anywhere, even between a CR and its LF.
- CRLF, LF and CR all end lines.
- Comments (lines starting with `:`), unknown fields and blocks without `data` are skipped.
- A leading byte order mark is ignored.
- An event the stream ends before completing is dropped.
- An `id` containing a NULL character is ignored, and a `retry` that is not all digits too.
