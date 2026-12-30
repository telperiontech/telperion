## The same action on both sides

`action` knows no framework and touches no DOM. It needs RxJS and an `AbortController`, so it runs in a page, a worker, a browser extension and Node.js.

An action has no retry, timeout or cache of its own. Put them in the work:

```ts
import { action } from '@telperion/app-kit/action';

const load = action((id: string, { signal }) => fetch(`/api/items/${id}`, {
  signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
}));
```

`signal` is not aborted once the work ended, so the returned `Response` can still be read.

## In a browser

**Saving while someone types.** At most one request at a time, and always the last text:

```ts
const save = action((text: string) => api.put('/draft', { text }), { strategy: 'trailing' });

editor.addEventListener('input', () => save.run(editor.value));
```

**An owner that can come back.** Some owners leave and return with the same objects: a custom element can be moved in the document. `dispose()` is final, so such an owner calls `cancel()` when it leaves, and connects a stream of inputs itself instead of passing `runs`:

```ts
const send = action(sendDraft); // once per owner

function connect() {
  const subscription = drafts$.subscribe(send.run);

  return () => {
    subscription.unsubscribe();
    send.cancel();
  };
}
```

An action without `runs` holds nothing between its runs, so one that is no longer used needs no `dispose()`.

## With a framework

| Framework | Use | It adds |
| --- | --- | --- |
| Angular | [`actionSignal`](/ng-pack/guides/actions) of `@telperion/ng-pack/action-signal` | signals, `HttpClient`, reloads and error messages |
| React | [`useAction`](/react-utils/guides/actions) of `@telperion/react-utils` | the state for the render, and an end when the component unmounts |

Both use the strategies and the state of this package.

## On a server

**A report several people ask for.** The first request builds it, and those that arrive meanwhile get the same one:

```ts
const report = action((month: string, { signal }) => buildReport(month, signal), {
  strategy: 'join',
  by: month => month,
});

app.get('/reports/:month', async (request, response) => {
  response.json(await report.call(request.params.month));
});
```

Everything the answer depends on belongs in the key. When a report differs per customer, the key needs the customer too, or one gets the report of another.

**A periodic job.** With the default strategy it skips a tick while it is running, and a failure does not end it:

```ts
import { timer } from 'rxjs';

const cleanup = action(() => deleteExpired(), { runs: timer(0, 60_000) });

cleanup.failed.subscribe(error => logger.error(error));
```

**A clean shutdown.** `dispose()` cancels the work going on, stops following `runs` and drops every later call. The Observables complete once the last run settled, so an `after` that is still busy can be waited for:

```ts
import { lastValueFrom } from 'rxjs';

process.once('SIGTERM', async () => {
  cleanup.dispose();
  await lastValueFrom(cleanup.state);
  await database.close();
});
```

Two things to know on a server:

- **An action lives in one process.** With several instances, each builds its own report and runs its own cleanup. Work that must happen once in all of them needs a lock they share, e.g. in the database.
- **The last value and result stay** in `state` until the next run, `reset()` or the end of the action. Nothing is kept per key.
