# @telperion/ng-pack/action-signal

Mutations (POST, PATCH, DELETE, …) as signals: the counterpart of [`fetcherSignal`](../fetcher-signal/README.md) for requests a user triggers.

## Features

- 🚦 **Signals for every state** — `pending`, `inputs`, `error`, `message`, `result`, and the last result as the signal's value
- 🔒 **No double submits** — runs go through `exhaustMap` by default; `concat`, `merge` and `switch` are one option away
- 🔁 **Reloads after success** — give the `fetcherSignal`s that show the changed data; the action stays pending until they have their new values
- 🧩 **Two request forms** — an `Observable`/`Promise` from `HttpClient`, or a `constructFetcher()` call with its `[error, value]` tuple
- 📝 **Template-driven forms** — `(tngValidSubmit)="invite.run($event)"`, and `[tngResetOn]="invite.succeeded"` clears the form after a success
- 💬 **Messages by status** — `messages: { 404: 'This board was deleted' }` words `message` for known statuses
- 🌊 **Reactive inside** — runs are a stream (`Subject` → strategy operator → `scan`); no flags are set in one method and read in another

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/action-signal`.

```bash
npm install @telperion/ng-pack
```

It needs `HttpClient` (`provideHttpClient()`).

## Why

The same block tends to be written once per service:

```ts
async #run<T>(action: BusyAction, request: Promise<[unknown, T]>, onSuccess: (result: T) => Promise<void>) {
  this.busy.set(action);
  this.actionError.set(null);
  try {
    const [error, result] = await request;
    if (error) { this.actionError.set(messageOf(error)); return false; }
    await onSuccess(result);
    return true;
  } finally {
    this.busy.set(null);
  }
}
```

With `actionSignal` each action is one declaration, and its state is derived from its runs.

## Usage

```ts
import { Injectable, computed } from '@angular/core';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

@Injectable()
export class MembersService {
  readonly members = fetcherSignal<Member[]>({ url: '/api/members', fallback: [] });
  readonly invitations = fetcherSignal<Invitation[]>({ url: '/api/invitations', fallback: [] });

  // constructFetcher form: the tuple's error fails the run
  readonly invite = actionSignal({
    fetch: (body: InviteRequest, fetcher) => fetcher.post<IssuedInvitation>('/api/invitations', body),
    reloads: [this.invitations],
  });

  // HttpClient form: an Observable (or a Promise) whose error fails the run
  readonly remove = actionSignal({
    request: (userId: string, http) => http.delete<void>(`/api/members/${userId}`),
    reloads: [this.members],
  });

  // The last invitation link, derived instead of set in a callback
  readonly issuedInvitation = computed(() => this.invite());
}
```

```html
<form (tngValidSubmit)="service.invite.run($event)" [tngResetOn]="service.invite.succeeded">
  <tui-field label="Email"><input type="email" name="email" ngModel required email /></tui-field>
  @if (service.invite.message(); as message) {
    <p role="alert">{{ message }}</p>
  }
  <button type="submit" [disabled]="service.invite.pending()">
    {{ service.invite.pending() ? 'Inviting…' : 'Invite' }}
  </button>
</form>

@for (member of service.members(); track member.id) {
  <button [disabled]="service.remove.inputs().includes(member.id)" (click)="service.remove.run(member.id)">Remove</button>
}
```

### Strategies

| `strategy` | A run that arrives while another is in flight | `inputs()` |
| --- | --- | --- |
| `'exhaust'` (default) | is ignored | at most one |
| `'concat'` | waits and runs after the earlier ones | the running one |
| `'merge'` | runs at once, in parallel | every running one |
| `'switch'` | cancels the running request and replaces it | the new one |

### Closing a dialog after a success

`result` is a new object for every run, so it works as the `source` of a `linkedSignal` that resets the
dialog's state after each run:

```ts
readonly removing = linkedSignal<ActionResult<string, void> | null, Member | null>({
  source: this.service.remove.result,
  computation: () => null,
});
```

```html
<tp-dialog [open]="removing() !== null" (tp-dialog-close)="removing.set(null)">
  <p>Remove {{ removing()?.name }}?</p>
  <button [disabled]="service.remove.pending()" (click)="service.remove.run(removing()!.id)">Remove</button>
</tp-dialog>
```

`succeeded` and `settled` are streams of the same runs, for anything else that follows a run (navigating, a toast).

### Inputs from a stream

Next to `run()`, the `runs` option takes an `Observable` of inputs, e.g. a `Subject` the template feeds.

### Use outside an injection context

Pass an `Injector` as the second argument.

### When the injector is destroyed

No new runs start, and a request still in flight is cancelled. A run whose request already
succeeded still reloads its fetchers and settles, so `succeeded` and `settled` reach subscribers
outside the component even when a reload removes the component that holds the action (e.g. a
deleted row).

### Messages by status

`message` reads the error with `describeHttpError`. Give `messages` to word the statuses you know:

```ts
readonly remove = actionSignal({
  request: (id: string, http) => http.delete<void>(`/api/boards/${id}`),
  messages: { 404: 'This board was deleted', 409: 'The board is locked' },
});
```

Other statuses, and errors that are not an `HttpErrorResponse`, keep `describeHttpError`'s message.

## API Reference

### `actionSignal<Input, Result, E>(options, injector?): ActionSignal<Input, Result>`

`options` is either `ActionSignalRequestOptions` or `ActionSignalFetchOptions`:

| Option | Type | Description |
| --- | --- | --- |
| `request` | `(input, http: HttpClient) => ObservableInput<Result>` | The request; an error or rejection fails the run, the last value is the result |
| `fetch` | `(input, fetcher: Fetcher<E>) => Promise<TryCatchResult<Result, E>>` | The request through a fetcher made once for the action; the tuple's error fails the run |
| `strategy` | `'exhaust' \| 'concat' \| 'merge' \| 'switch'` | See [Strategies](#strategies); default `'exhaust'` |
| `reloads` | `readonly FetcherSignal<unknown>[]` | Reloaded in parallel after each success; a failed reload does not fail the action |
| `runs` | `Observable<Input>` | More inputs, next to `run()` |
| `messages` | `Partial<Record<number, string>>` | `message` texts by HTTP status, before `describeHttpError` |

### `ActionSignal<Input, Result>`

| Member | Type | Description |
| --- | --- | --- |
| `()` | `Result \| undefined` | The result of the last successful run |
| `run(input)` | `void` | Starts a run (subject to `strategy`); does not use `this` |
| `reset()` | `void` | Forgets the last result, value and error; runs in flight go on |
| `pending` | `Signal<boolean>` | Whether a run is in flight |
| `inputs` | `Signal<readonly Input[]>` | Inputs of the runs in flight |
| `error` | `Signal<unknown>` | The last run's error; `null` once a new run starts and after a success |
| `message` | `Signal<string \| null>` | `error` as the `messages` text for its status, else through [`describeHttpError`](../utils/README.md#describe-http-error) |
| `result` | `Signal<ActionResult \| null>` | `{ input, value }` or `{ input, error }` of the last run |
| `succeeded` | `Observable<Result>` | The result of each successful run |
| `settled` | `Observable<ActionResult>` | How each run ended |

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
