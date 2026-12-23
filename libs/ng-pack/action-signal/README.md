# @telperion/ng-pack/action-signal

Mutations (POST, PATCH, DELETE, …) as signals: the counterpart of [`fetcherSignal`](../fetcher-signal/README.md) for requests a user triggers. Work that is not an HTTP request (a message to another window, `getUserMedia`, IndexedDB, …) fits too.

## Features

- 🚦 **Signals for every state** — `pending`, `inputs`, `error`, `message`, `result`, and the last result as the signal's value
- 🔒 **No double submits** — runs go through `exhaustMap` by default; `concat`, `merge` and `switch` are one option away
- 🔁 **Reloads after success** — give the `fetcherSignal`s that show the changed data; the action stays pending until they have their new values
- 🧩 **One request, any work** — `request` returns an `Observable` or a `Promise`; its context gives `http` and a `fetcher`, resolved only when read, so work that is not an HTTP request needs no `HttpClient`
- 🛡️ **No silent successes** — returning a fetcher's `[error, value]` tuple does not compile
- 📝 **Template-driven forms** — `(tngValidSubmit)="invite.run($event)"`, and `[tngResetOn]="invite.succeeded"` clears the form after a success
- 💬 **Messages by code and status** — `codes: { LAST_OWNER: 'Keep one owner' }` and `messages: { 404: 'This board was deleted' }` word `message` for known refusals
- 🧮 **State from several actions** — `foldActions(initial, [onSuccess(create, …), onSuccess(revoke, …)])` folds their outcomes into one signal
- 🌊 **Reactive inside** — runs are a stream (`Subject` → strategy operator → `scan`); no flags are set in one method and read in another

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/action-signal`.

```bash
npm install @telperion/ng-pack
```

`HttpClient` (`provideHttpClient()`) is needed only by the requests that read `http` or `fetcher`
from their context. Without it, such a run fails with the injector's error, in `error` and `message`.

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

  // Through the fetcher: throw the tuple's error to fail the run
  readonly invite = actionSignal({
    request: async (body: InviteRequest, { fetcher }) => {
      const [error, invitation] = await fetcher.post<IssuedInvitation>('/api/invitations', body);
      if (error) throw error;
      return invitation;
    },
    reloads: [this.invitations],
  });

  // Through HttpClient: an Observable whose error fails the run
  readonly remove = actionSignal({
    request: (userId: string, { http }) => http.delete<void>(`/api/members/${userId}`),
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

### The request

`request(input, context)` returns an `Observable` or a `Promise`: an error or a rejection fails the
run, the last value is the result, and a run that completes without a value succeeds with `undefined`.

The context has two getters, each resolved when the request reads it, not when the action is created:

| `context` | What it is |
| --- | --- |
| `http` | Angular's `HttpClient` |
| `fetcher` | A [`constructFetcher()`](../utils/README.md) fetcher without retries, so a mutation is never sent twice (`fetcher.withRetry(…)` for retries) |

A request that reads neither needs no `HttpClient`; one that reads them without a provider fails that
run with the injector's error.

### Several calls in a row

The fetcher's `[error, value]` tuples let one request decide which failures fail the run: throw those,
and go on after the others.

```ts
readonly invite = actionSignal({
  request: async (body: InviteRequest, { fetcher }) => {
    const [error, invitation] = await fetcher.post<IssuedInvitation>('/api/invitations', body);
    if (error) throw error;
    // The invitation stands even when the email fails, so that error is not thrown
    await fetcher.post<void>(`/api/invitations/${invitation.id}/email`, null);
    return invitation;
  },
});
```

A request that returns the tuple itself does not compile: a failed call would resolve, and the run
would pass as a success.

```ts
actionSignal({
  // Error: 'Unwrap the fetcher tuple: throw its error and return its value'
  request: (id: string, { fetcher }) => fetcher.delete<void>(`/api/members/${id}`),
});
```

### Work that is not an HTTP request

A request that does not read its context needs no `HttpClient`: a message to another window,
`getUserMedia`, a write to IndexedDB, … Strategies, `reloads`, `succeeded` and `message` work the same way.

Asking for the camera and the microphone:

```ts
readonly media = actionSignal({
  request: (constraints: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(constraints),
});

// The granted stream, derived from the last successful run
readonly stream = computed(() => this.media() ?? null);
```

```html
<button [disabled]="media.pending()" (click)="media.run({ audio: true, video: true })">Turn on the camera</button>
@if (media.message(); as message) {
  <!-- e.g. 'Permission denied' when the user blocks the camera -->
  <p role="alert">{{ message }}</p>
}
```

A request to the host window through [`@telperion/messenger`](../../messenger/README.md): a
`{ single: true }` request returns a `Promise` of the host's answer, and rejects with the host's error:

```ts
class CallHostClient extends IframeMessageClient {
  @Request('call/join', { single: true })
  join(roomId: string): Promise<JoinedCall> {
    return null!; // Implementation handled by decorator
  }
}

@Component({ /* … */ })
export class CallComponent {
  readonly #host = inject(CallHostClient);

  readonly join = actionSignal({ request: (roomId: string) => this.#host.join(roomId) });
}
```

Use `exhaust` (the default) or `concat` for such work: `switch` and a destroyed injector unsubscribe
from the run, which stops an `Observable` but cannot take back a `Promise` that has already started.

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

### Messages by code and status

`message` reads the error with `describeHttpError`. Give `messages` to word the statuses you know:

```ts
readonly remove = actionSignal({
  request: (id: string, { http }) => http.delete<void>(`/api/boards/${id}`),
  messages: { 404: 'This board was deleted', 409: 'The board is locked' },
});
```

When the server names the reason of a refusal in a `code` of its body (`{ code: 'LOCKED', message, by }`),
word it by that code with `codes`, so the client never depends on the server's wording. An entry is a text
or a function of the body's details, and it comes before `messages`:

```ts
readonly remove = actionSignal({
  request: (id: string, { http }) => http.delete<void>(`/api/boards/${id}`),
  codes: BOARD_ERRORS, // ErrorCodeMessages from @telperion/ng-pack/utils, shared with the templates' describeHttpError pipe
  messages: { 404: 'This board was deleted' },
});

const BOARD_ERRORS: ErrorCodeMessages = {
  LOCKED: ({ by }) => `${by} is editing this board`,
  LAST_BOARD: 'A project needs at least one board.',
};
```

Other codes and statuses, and errors that are not an `HttpErrorResponse`, keep `describeHttpError`'s message,
unless you give a `fallback`. When the server's messages are written for developers, give the page one
sentence for anything else, and an `offline` one for a request that never got an answer:

```ts
readonly rename = actionSignal({
  request: (name: string, { http }) => http.patch<Board>('/api/boards/1', { name }),
  messages: { 409: 'The name is taken.' },
  offline: 'The service could not be reached. Please try again.',
  fallback: 'Something went wrong. Please try again.',
});
```

### App-wide messages: `provideHttpErrorMessages`

Most pages say the same two sentences: one for a request that got no answer, one for anything else.
State them once for the app with `provideHttpErrorMessages` from `@telperion/ng-pack/utils`, and let
each action word only what is its own:

```ts
// app.config.ts
import { provideHttpErrorMessages } from '@telperion/ng-pack/utils';

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpErrorMessages({
      offline: 'The service could not be reached. Please try again.',
      fallback: 'Something went wrong. Please try again.',
      statuses: { 403: 'You may not do this.' },
    }),
  ],
};

// a page
readonly rename = actionSignal({
  request: (name: string, { http }) => http.patch<Board>('/api/boards/1', { name }),
  messages: { 409: 'The name is taken.' }, // 403, 0 and the rest come from the app
});
```

An action's options merge over the defaults: its `messages` and `codes` entry by entry over the
provider's `statuses` and `codes`, its own `offline` and `fallback` in place of the provider's. A
provider in a route or component injector merges over its parent's the same way, and the
`describeHttpError` pipe starts from the same defaults, so templates word errors as the actions do.

### One message for several actions

When one place shows the error of several actions, read their messages in order: each is already
worded by its own options over the app defaults. Share the page's status texts as a constant:

```ts
const BOARD_MESSAGES = { 404: 'This board was deleted.', 409: 'The board is locked.' };

readonly rename = actionSignal({ request: …, messages: BOARD_MESSAGES });
readonly archive = actionSignal({ request: …, messages: BOARD_MESSAGES });
readonly error = computed(() => this.rename.message() ?? this.archive.message());
```

### Writes to one API with the same header and codes

When every write to an API carries the same header (e.g. one that its server requires against CSRF)
and words the same error codes, you don't need a wrapper around `actionSignal`. Give the API a service
in [`provideApi()`](../http/README.md) and let [`apiHeadersInterceptor`](../http/README.md#apiheadersinterceptoroptions-httpinterceptorfn)
add the header to its requests; share the codes as one constant:

```ts
provideHttpClient(withInterceptors([
  apiHeadersInterceptor({ service: 'admin', authenticated: false, headers: () => ({ 'x-admin': '1' }) }),
  apiInterceptor,
])),
provideApi({ services: { admin: '/api/admin' } }),
```

```ts
const ADMIN_ERRORS: ErrorCodeMessages = {
  sign_in_required: 'Your sign-in is too old. Sign in again to go on.',
  not_admin: 'This account is not an admin.',
};

readonly invite = actionSignal({
  request: (body: InviteRequest, { http }) => http.post<Invitation>('@admin/invitations', body),
  codes: ADMIN_ERRORS,
  reloads: [this.people],
});

readonly remove = actionSignal({
  request: (id: string, { http }) => http.delete<void>(`@admin/people/${id}`),
  codes: ADMIN_ERRORS,
  reloads: [this.people],
});
```

`@admin/…` is an anonymous request (no access token), which suits a cookie session; use `@@admin/…`
and `authenticated: true` (the default) for an API behind `provideApi({ auth })`. The header also goes on
the `fetcherSignal`s of the service, which does no harm. On the server, `createSignInGuard` of
[`@telperion/nest-pack/auth`](https://github.com/telperiontech/telperion/tree/main/libs/nest-pack#create-sign-in-guard)
requires such a header on writes.

### State that several actions update

Some state is held from one action's result and changed or dropped by others: a secret shown once
after it is created, until it is revoked. `foldActions` derives it from the actions' events; nothing
sets it from outside.

Before: every event turned into a "state → state" function by hand, folded with `scan` and `toSignal`,
and a `void` action read through `settled`, because only its input knows which record went away:

```ts
readonly issuedSecret = toSignal(
  merge(
    this.createSecret.succeeded.pipe(map((secret) => (): IssuedRelaySecret | null => secret)),
    this.revokeSecret.settled.pipe(
      filter((result) => 'value' in result),
      map(({ input }) => (held: IssuedRelaySecret | null) => (held?.id === input ? null : held)),
    ),
  ).pipe(scan((held: IssuedRelaySecret | null, next) => next(held), null)),
  { initialValue: null },
);
```

After:

```ts
import { foldActions, onChange, onSuccess } from '@telperion/ng-pack/action-signal';

readonly issuedSecret = foldActions<IssuedRelaySecret | null>(null, [
  onSuccess(this.createSecret, (_held, secret) => secret),
  onSuccess(this.revokeSecret, (held, _void, secretId) => (held?.id === secretId ? null : held)),
  onSuccess(this.revokeAllSecrets, () => null),
  // Another project's secret is not shown
  onChange(this.projectId, () => null),
]);
```

Each helper takes one action or several (`onSuccess([this.issueToken, this.rotateToken], (_held, token) => token)`)
and a function from the held state to the next one:

| Helper | Runs | `fn` |
| --- | --- | --- |
| `onSuccess(actions, fn)` | after each successful run | `(state, value, input) => state` |
| `onFailure(actions, fn)` | after each failed run | `(state, error, input) => state` |
| `onSettled(actions, fn)` | after each run | `(state, result) => state` |
| `onRun(actions, fn)` | as a run starts, before its request is sent | `(state, input) => state` |
| `onChange(signal, fn, injector?)` | when the signal changes (not for its first value) | `(state, value) => state` |
| `on(observable, fn)` | for each value of any stream | `(state, value) => state` |

`onRun` and `onFailure` together make an optimistic update that rolls back:

```ts
readonly project = foldActions<Project>(initialProject, [
  onRun(this.rename, (project, { name }) => ({ ...project, name })),
  onFailure(this.rename, (project, _error, { previousName }) => ({ ...project, name: previousName })),
]);
```

`isActionSuccess` and `isActionFailure` narrow an `ActionResult`, e.g. in `onSettled` or as a
`filter` on `settled`. `foldActions` and `onChange` need an injection context; outside one, pass an
`Injector` to both.

## API Reference

### `actionSignal<Input, Result, E>(options, injector?): ActionSignal<Input, Result>`

`options` is an `ActionSignalOptions<Input, Result, E>`:

| Option | Type | Description |
| --- | --- | --- |
| `request` | `(input, context: ActionContext<E>) => ObservableInput<Result>` | The request; an error or rejection fails the run, the last value is the result. See [The request](#the-request) |
| `strategy` | `'exhaust' \| 'concat' \| 'merge' \| 'switch'` | See [Strategies](#strategies); default `'exhaust'` |
| `reloads` | `readonly FetcherSignal<unknown>[]` | Reloaded in parallel after each success; a failed reload does not fail the action |
| `runs` | `Observable<Input>` | More inputs, next to `run()` |
| `messages` | `Partial<Record<number, string>>` | `message` texts by HTTP status, before `describeHttpError`; over the `statuses` of `provideHttpErrorMessages` |
| `codes` | `ErrorCodeMessages` | `message` texts (or functions of the body) by the body's `code`, before `messages`; over the `codes` of `provideHttpErrorMessages` |
| `offline` | `string` | `message` when the request never got an answer (status `0`); default the provider's, else `'Cannot reach the server'` |
| `fallback` | `string` | `message` of every other error, in place of the server's text; default the provider's |

### `ActionContext<E>`

| Member | Type | Description |
| --- | --- | --- |
| `http` | `HttpClient` | Injected when read |
| `fetcher` | `Fetcher<E>` | Made when read, without retries; `E` is `actionSignal`'s third type argument (`FetcherError` by default) |

### `ActionSignal<Input, Result>`

| Member | Type | Description |
| --- | --- | --- |
| `()` | `Result \| undefined` | The result of the last successful run |
| `run(input)` | `void` | Starts a run (subject to `strategy`); does not use `this` |
| `reset()` | `void` | Forgets the last result, value and error; runs in flight go on |
| `pending` | `Signal<boolean>` | Whether a run is in flight |
| `inputs` | `Signal<readonly Input[]>` | Inputs of the runs in flight |
| `error` | `Signal<unknown>` | The last run's error; `null` once a new run starts and after a success |
| `message` | `Signal<string \| null>` | `error` as the `codes` text for its body's code, else the `messages` text for its status, else through [`describeHttpError`](../utils/README.md#describe-http-error) |
| `result` | `Signal<ActionResult \| null>` | `{ input, value }` or `{ input, error }` of the last run |
| `started` | `Observable<Input>` | The input of each run as it starts (a run the `strategy` ignores never starts) |
| `succeeded` | `Observable<Result>` | The result of each successful run |
| `failed` | `Observable<unknown>` | The error of each failed run, e.g. for `[tngResetOn]`; with its input: `settled.pipe(filter(isActionFailure))` |
| `settled` | `Observable<ActionResult>` | How each run ended |

### `foldActions<T>(initial, reducers, injector?): Signal<T>`

Starts at `initial` and applies every update of `reducers` (`readonly ActionReducer<T>[]`, where
`ActionReducer<T>` is `Observable<(state: T) => T>`) in the order they arrive. The helpers that make
reducers are listed in [State that several actions update](#state-that-several-actions-update).

### `isActionSuccess(result)` / `isActionFailure(result)`

Type guards that narrow an `ActionResult` to `ActionSuccess` or `ActionFailure`, also for a `void` action.

### `ActionInput<A>` / `ActionValue<A>`

The input and result types of an `ActionSignal` (of a union of actions, the unions of theirs).

## Migrating from 5.x

`fetch` is gone, and the second argument of `request` is the context instead of `HttpClient`:

| 5.x | 6.x |
| --- | --- |
| `request: (id, http) => http.delete(…)` | `request: (id, { http }) => http.delete(…)` |
| `request: (id) => promise` | unchanged |
| `fetch: (body, fetcher) => fetcher.post<T>(…)` | `request: async (body, { fetcher }) => { const [error, value] = await fetcher.post<T>(…); if (error) throw error; return value; }` |

`ActionSignalRequestOptions`, `ActionSignalFetchOptions` and `ActionSignalBaseOptions` are now the one
`ActionSignalOptions`. `HttpClient` is no longer injected when the action is created.

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
