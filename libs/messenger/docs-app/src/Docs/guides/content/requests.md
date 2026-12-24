## Requests are sent eagerly

A `@Request` method sends its message **when it is called**, not when the returned `Observable` is subscribed. Calling it without subscribing still sends the message, and subscribing twice does not send it twice.

Subscribe right away: responses that arrive before the subscription are not replayed.

```mermaid
sequenceDiagram
  participant App
  participant C as Client
  participant H as Host
  App->>C: client.progress(jobId)
  C->>H: { path: "progress", body: jobId, id }
  Note over App,C: sent now, before anyone subscribes
  H-->>C: { id, body: 10, completed: false }
  Note over C: no subscriber yet: 10 is lost
  App->>C: progress$.subscribe(...)
  H-->>C: { id, body: 50, completed: false }
  C-->>App: 50
```

```ts
const progress$ = client.progress(jobId); // sent now
progress$.subscribe((percent) => render(percent)); // subscribe before the first response arrives
```

## Streams of responses

Without options, the stub returns an `Observable` of every response. It completes when the host's `Observable` completes, and errors when the host's errors.

```ts
class Host extends WorkerMessageHost {
  @Listen('countdown')
  countdown(from: number): Observable<number> {
    return interval(1000).pipe(map((index) => from - index), take(from + 1));
  }
}

client.countdown(3).subscribe({
  next: (value) => console.log(value), // 3, 2, 1, 0
  complete: () => console.log('done'),
});
```

## Single responses

A request that is answered once can return a `Promise` of the first response instead, with `{ single: true }`. TypeScript only accepts the option on stubs typed to return a `Promise`.

```ts
class SignInFrameClient extends IframeMessageClient {
  @Request('sign-in/done', { single: true })
  done(result: SignInResult): Promise<boolean> {
    return null!;
  }
}

const accepted = await client.done({ next: '/home' });
```

```mermaid
sequenceDiagram
  participant App
  participant C as Client
  participant H as Host
  App->>C: await client.done(result)
  C->>H: { path: "sign-in/done", body: result, id }
  alt the host answers
    H-->>C: { id, body: true, completed: false }
    C-->>App: resolves with true
    Note over C: later responses are ignored
  else the host completes without answering
    H-->>C: { id, completed: true }
    C-->>App: rejects with EmptyError
  else the host reports an error
    H-->>C: { id, completed: true, error }
    C-->>App: rejects with the error
  end
```

The promise:

- resolves with the first response (a handler returning `void` or `Promise<void>` responds with `undefined`),
- rejects with the error the host reports, or the transport's error when sending fails,
- rejects with rxjs' `EmptyError` when the host completes without responding, e.g. a handler returning `EMPTY`.

## Errors

A handler reports an error by returning a failing `Observable` or a rejected `Promise`. The client's `Observable` errors, or its `Promise` rejects, with that error; the request is over.

```ts
@Listen('save')
save(document: Draft): Observable<void> {
  return document.title ? store(document) : throwError(() => new Error('A title is required'));
}
```

Errors travel like any other body, so what arrives depends on the transport: windows and workers clone `Error` objects, while Chrome's extension ports and WebRTC send JSON, where an `Error` arrives as an empty object (`{}`). The request still fails there, but without a message. Report a plain object, such as `{ message: 'A title is required' }`, when the client reads the reason.

## Try it

The [iframe](./iframe) and [Web Worker](./worker) guides have a live demo with one button per case: a single answer, a stream, an error and an empty answer. Its wire log shows each step on the client and on the host.
