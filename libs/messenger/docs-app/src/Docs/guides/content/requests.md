## Requests are sent eagerly

A `@Request` method sends its message **when it is called**, not when the returned `Observable` is subscribed. Calling it without subscribing still sends the message, and subscribing twice does not send it twice.

Subscribe right away: responses that arrive before the subscription are not replayed.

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

Errors travel like any other body, so what arrives depends on the transport: windows and workers clone `Error` objects, WebRTC sends JSON.

## Try it

The [iframe](./iframe) and [Web Worker](./worker) guides have a live demo with one button per case: a single answer, a stream, an error and an empty answer. Its wire log shows each step on the client and on the host.
