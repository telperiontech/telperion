# @telperion/ng-pack/action-signal

Mutations (POST, PATCH, DELETE, …) as signals: the counterpart of [`fetcherSignal`](../fetcher-signal/README.md) for requests a user triggers. Work that is not an HTTP request (a message to another window, `getUserMedia`, IndexedDB, …) fits too.

It is an [`action`](../../app-kit/src/action/README.md) of `@telperion/app-kit/action` bound to Angular: that package owns the runs, the strategies and the state, this one adds signals, `HttpClient`, reloads and messages.

## Features

- 🚦 **Signals for every state** — `pending`, `inputs`, `error`, `message`, `result`, and the last result as the signal's value
- 🔒 **No double submits** — a run during another one is ignored by default; `concat`, `merge`, `switch` and `trailing` are one option away
- 🔁 **Reloads after success** — give the `fetcherSignal`s that show the changed data; the action stays pending until they have their new values
- 🧩 **One request, any work** — `request` returns an `Observable` or a `Promise`; its context gives `http` and a `fetcher`, resolved only when read, so work that is not an HTTP request needs no `HttpClient`
- 🛡️ **No silent successes** — returning a fetcher's `[error, value]` tuple does not compile
- 📝 **Template-driven forms** — `(tngValidSubmit)="invite.run($event)"`, and `[tngResetOn]="invite.succeeded"` clears the form after a success
- 💬 **Errors in your words** — `errors: httpErrors({ 404: 'This board was deleted', LAST_OWNER: 'Keep one owner' })` words `message` for the errors you know, of requests and of any other work
- 🧮 **State from several actions** — `foldActions(initial, [onSuccess(create, …), onSuccess(revoke, …)])` folds their outcomes into one signal
- 🌊 **Reactive inside** — the state is folded from the runs; no flags are set in one method and read in another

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

`http` and `fetcher` of the context are resolved when the request reads them, not when the action is created:

| `context` | What it is |
| --- | --- |
| `http` | Angular's `HttpClient` |
| `fetcher` | A [`constructFetcher()`](../utils/README.md) fetcher without retries, so a mutation is never sent twice (`fetcher.withRetry(…)` for retries) |
| `signal` | An `AbortSignal`, aborted when the run is cancelled during its request: see [Cancelling a Promise](#cancelling-a-promise) |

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

### Cancelling a Promise

`switch` and a destroyed injector cancel the request in flight. An `Observable` (`http`) is
unsubscribed; a `Promise` goes on unless its work gets the context's `signal`:

```ts
readonly search = actionSignal({
  strategy: 'switch',
  request: async (text: string, { signal }) => {
    const response = await fetch(`/api/search?q=${encodeURIComponent(text)}`, { signal });
    return (await response.json()) as Found[];
  },
});
```

The calls of `fetcher` take no signal. In a request with several of them, `signal.throwIfAborted()`
between two calls keeps a cancelled run from sending the next one. For work that cannot be stopped at
all, use `exhaust` (the default) or `concat`: its result would be dropped, but the work still happens.

### Strategies

| `strategy` | A run that arrives while another is in flight | `inputs()` |
| --- | --- | --- |
| `'exhaust'` (default) | is ignored | at most one |
| `'concat'` | waits and runs after the earlier ones | the running one |
| `'merge'` | runs at once, in parallel | every running one |
| `'switch'` | cancels the running request and replaces it | the new one |
| `'trailing'` | waits, but only the newest waiting one is kept and runs next | the running one |
| `'join'` | shares the running one: no second request is sent | at most one |

`trailing` suits saving while someone types: at most one request at a time, and the last text always
arrives. `join` differs from `exhaust` only for a caller that awaits the answer of its run, which an
`actionSignal` has no method for: with `run()` they look the same. Use an `action` of `@telperion/app-kit/action`
and its `call()` for that.

```ts
readonly saveDraft = actionSignal({
  strategy: 'trailing',
  request: (text: string, { http }) => http.put<void>('/api/draft', { text }),
});
```

A run started by a subscriber of `started`, `succeeded`, `failed` or `settled` is handled once every
subscriber heard of that event, so the run that just settled is no longer in its way.

### Closing a dialog after a success

`dialogSignal` of [`@telperion/ng-pack/dialog`](../dialog/README.md) holds what the dialog is about. Given the
action, it closes after a success and stays open after a failure, with the message on screen:

```ts
readonly removing = dialogSignal<Member>(this.service.remove);
```

```html
<dialog [tngDialog]="removing">
  @if (removing.shown(); as member) {
    <p>Remove {{ member.name }}?</p>
    @if (service.remove.message(); as message) { <p role="alert">{{ message }}</p> }
    <button [disabled]="service.remove.pending()" (click)="service.remove.run(member.id)">Remove</button>
  }
</dialog>
```

`succeeded` and `settled` are streams of the same runs, for anything else that follows a run (navigating, a toast).

### Inputs from a stream

Next to `run()`, the `runs` option takes an `Observable` of inputs, e.g. a `Subject` the template feeds.

An error of that stream ends the stream, not the action: it is reported as uncaught (RxJS's
`reportUnhandledError`, which Angular's `provideBrowserGlobalErrorListeners()` hands to the
`ErrorHandler`), the signals stay readable and `run()` goes on working. Before `@telperion/action` it
was thrown wherever a signal of the action was read. Put a `catchError` on the stream to handle it.

### Use outside an injection context

Pass an `Injector` as the second argument.

### When the injector is destroyed

No new runs start, and a request still in flight is cancelled, with `pending` back to `false`. A run whose request already
succeeded still reloads its fetchers and settles, so `succeeded` and `settled` reach subscribers
outside the component even when a reload removes the component that holds the action (e.g. a
deleted row).

### Errors in your words

`message` is the error as a sentence for the user, and `describe(error)` words any error the same way, such as one from
`settled`. Say what you know in `errors`: a rule, or a list of rules that are asked in order.

```ts
import { httpErrors } from '@telperion/ng-pack/utils';

readonly remove = actionSignal({
  request: (id: string, { http }) => http.delete<void>(`/api/boards/${id}`),
  errors: httpErrors({
    404: 'This board was deleted.',
    403: ({ serverMessage }) => serverMessage,
    // The server names its reason: { code: 'LOCKED', by: 'Ada' }
    LOCKED: ({ body }) => `${body['by']} is editing this board.`,
    offline: 'The service could not be reached.',
  }),
  fallback: 'The board could not be deleted.',
});
```

An action is not always a request, so a rule is any function that words an error, or answers `null` for one it does not
know. `errorOf` and `errorNamed` of `@telperion/js-utils/error` make the common ones:

```ts
import { errorNamed, errorOf } from '@telperion/js-utils/error';

readonly send = actionSignal({
  request: (file: File) => this.#peer.send(file),
  errors: [
    errorOf(TransferError, ({ reason }) => TRANSFER_TEXTS[reason]),
    errorNamed({ NotAllowedError: 'Allow access to the file first.' }),
  ],
});
```

These are asked in order, and the first answer counts:

1. the action's `errors`
2. the app's `errors` (`provideErrorMessages`)
3. the action's `fallback`
4. the app's `fallback`
5. the error itself: what the server said, else `Cannot reach the server` or the status; the message of any other error

So a general sentence of one action never hides what the app says about a known error. See
[`httpErrors`](../utils/README.md#errors-in-your-words) for all an entry can read.

### App-wide messages: `provideErrorMessages`

Say what most pages have in common once for the app, and let each action word only what is its own:

```ts
// app.config.ts
import { httpErrors, provideErrorMessages } from '@telperion/ng-pack/utils';

export const appConfig: ApplicationConfig = {
  providers: [
    provideErrorMessages({
      errors: httpErrors({ 403: 'You may not do this.', offline: 'The service could not be reached. Please try again.' }),
      fallback: 'Something went wrong. Please try again.',
    }),
  ],
};

// a page
readonly rename = actionSignal({
  request: (name: string, { http }) => http.patch<Board>('/api/boards/1', { name }),
  errors: httpErrors({ 409: 'The name is taken.' }), // the rest comes from the app
});
```

A provider in a route or component injector adds to its parent's: its rules are asked first, and its `fallback` takes
the place of the parent's. The `describeError` pipe and `errorDescriber` say the same as the actions.

### One message for several actions

When one place shows the error of several actions, read their messages in order. Share the page's rule as a constant:

```ts
const BOARD_ERRORS = httpErrors({ 404: 'This board was deleted.', 409: 'The board is locked.' });

readonly rename = actionSignal({ request: …, errors: BOARD_ERRORS });
readonly archive = actionSignal({ request: …, errors: BOARD_ERRORS });
readonly error = computed(() => this.rename.message() ?? this.archive.message());
```

### Writes to one API with the same header and codes

When every write to an API carries the same header (e.g. one that its server requires against CSRF)
and has the same error codes, you don't need a wrapper around `actionSignal`. Give the API a service
in [`provideApi()`](../http/README.md) and let [`apiHeadersInterceptor`](../http/README.md#apiheadersinterceptoroptions-httpinterceptorfn)
add the header to its requests; share the rule for its codes as one constant:

```ts
provideHttpClient(withInterceptors([
  apiHeadersInterceptor({ service: 'admin', authenticated: false, headers: () => ({ 'x-admin': '1' }) }),
  apiInterceptor,
])),
provideApi({ services: { admin: '/api/admin' } }),
```

```ts
const ADMIN_ERRORS = httpErrors({
  sign_in_required: 'Your sign-in is too old. Sign in again to go on.',
  not_admin: 'This account is not an admin.',
});

readonly invite = actionSignal({
  request: (body: InviteRequest, { http }) => http.post<Invitation>('@admin/invitations', body),
  errors: ADMIN_ERRORS,
  reloads: [this.people],
});

readonly remove = actionSignal({
  request: (id: string, { http }) => http.delete<void>(`@admin/people/${id}`),
  errors: ADMIN_ERRORS,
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
| `strategy` | `'exhaust' \| 'concat' \| 'merge' \| 'switch' \| 'trailing' \| 'join'` | See [Strategies](#strategies); default `'exhaust'` |
| `reloads` | `readonly FetcherSignal<unknown>[]` | Reloaded in parallel after each success; a failed reload does not fail the action |
| `runs` | `Observable<Input>` | More inputs, next to `run()`. See [Inputs from a stream](#inputs-from-a-stream) |
| `errors` | `ErrorRule \| readonly ErrorRule[]` | What `message` says about the errors this action knows, asked in order. See [Errors in your words](#errors-in-your-words) |
| `fallback` | `string` | `message` of an error neither these rules nor the app's know; default the app's, else the error's own message |

### `ActionContext<E>`

| Member | Type | Description |
| --- | --- | --- |
| `http` | `HttpClient` | Injected when read |
| `fetcher` | `Fetcher<E>` | Made when read, without retries; `E` is `actionSignal`'s third type argument (`FetcherError` by default) |
| `signal` | `AbortSignal` | Aborted when the run is cancelled during its request |

### `ActionSignal<Input, Result>`

| Member | Type | Description |
| --- | --- | --- |
| `()` | `Result \| undefined` | The result of the last successful run |
| `run(input)` | `void` | Starts a run (subject to `strategy`); does not use `this` |
| `reset()` | `void` | Forgets the last result, value and error; runs in flight go on |
| `pending` | `Signal<boolean>` | Whether a run is in flight |
| `inputs` | `Signal<readonly Input[]>` | Inputs of the runs in flight |
| `error` | `Signal<unknown>` | The last run's error; `null` once a new run starts and after a success. A run that fails with `null` or `undefined` shows only in `message`, `result`, `failed` and `settled` |
| `message` | `Signal<string \| null>` | `error` in words for the user: see [Errors in your words](#errors-in-your-words) |
| `describe(error)` | `string` | Any error in the words `message` has for it |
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
