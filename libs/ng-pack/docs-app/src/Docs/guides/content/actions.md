## One declaration per action

`actionSignal()` runs a request each time `run(input)` is called, and derives its state from those runs: `pending()`, `inputs()` (the inputs in flight), `error()`, `message()` and, as its value, the last result. No flag is set in one method and read in another.

```ts
import { Injectable, computed } from '@angular/core';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

@Injectable()
export class MembersService {
  readonly members = fetcherSignal<Member[]>({ url: '/api/members', fallback: [] });

  readonly remove = actionSignal({
    request: (userId: string, { http }) => http.delete<void>(`/api/members/${userId}`),
    reloads: [this.members],
  });
}
```

`request` returns an `Observable` or a `Promise`; an error fails the run, and the last value is its result. Its context has `http` (`HttpClient`) and `fetcher` (a [`constructFetcher()`](../utils/construct-fetcher) fetcher without retries), each injected only when read. Work that is not a request (`getUserMedia`, a messenger request, IndexedDB) reads neither and needs no `HttpClient`. The context also has the `signal` of the run, aborted when it is cancelled: pass it to `fetch` and other work that returns a `Promise`.

`reloads` lists the `fetcherSignal`s that show the changed data. The action stays pending until they have their new values, so the list never shows the old state after a success.

## No double submits

A run that arrives while another is in flight is ignored by default, like a button that cannot be pressed twice. `strategy` picks another rule:

| `strategy` | A run during another one |
| --- | --- |
| `exhaust` (default) | is ignored |
| `concat` | waits for the earlier ones |
| `merge` | runs next to them |
| `switch` | cancels the running one |
| `trailing` | waits; only the newest waiting one is kept |
| `join` | shares the running one (with `run()`, the same as `exhaust`) |

`trailing` saves a draft while someone types: one request at a time, and the last text always arrives.

The rules and the state come from `@telperion/app-kit/action`, which does the same without Angular.

## With a template-driven form

The form hands its value over on a valid submit, and resets itself after a success. The component has no form code.

```html
<form (tngValidSubmit)="service.invite.run($event)" [tngResetOn]="service.invite.succeeded">
  <input type="email" name="email" ngModel required email />
  @if (service.invite.message(); as message) {
    <p role="alert">{{ message }}</p>
  }
  <button type="submit" [disabled]="service.invite.pending()">Invite</button>
</form>
```

`message()` is the error as a sentence for the user. Say what you know in `errors`, a rule or a list of them:

```ts
import { errorNamed } from '@telperion/js-utils/error';
import { httpErrors } from '@telperion/ng-pack/utils';

readonly remove = actionSignal({
  request: (id: string, { http }) => http.delete<void>(`/api/boards/${id}`),
  errors: httpErrors({
    404: 'This board was deleted.',
    LOCKED: ({ body }) => `${body['by']} is editing this board.`, // { code: 'LOCKED', by: 'Ada' }
  }),
});

// Work that is not a request has rules of its own
readonly camera = actionSignal({
  request: () => navigator.mediaDevices.getUserMedia({ video: true }),
  errors: errorNamed({ NotAllowedError: 'Allow access to the camera first.' }),
});
```

State the app's sentences once with `provideErrorMessages({ errors, fallback })` from `@telperion/ng-pack/utils`. The action's rules are asked first, then the app's, then the action's `fallback`, then the app's; an error nobody knows says its own message. For one message from several actions, read `a.message() ?? b.message()`.

`succeeded`, `failed` and `settled` are `Observable`s of each run's outcome.

## In a dialog

`dialogSignal()` holds the item a dialog asks about. Given the action, it closes the dialog after a success and keeps it open, with the message, after a failure: see [Dialogs](./dialogs).

## State from several actions

`foldActions()` folds the outcomes of several actions into one signal, with a reducer per action: `onRun`, `onSuccess`, `onFailure` or `onSettled`.

```ts
readonly tokens = foldActions(initialTokens, [
  onSuccess(this.create, (tokens, created) => [...tokens, created]),
  onSuccess(this.revoke, (tokens, _, id) => tokens.filter((token) => token.id !== id)),
]);
```
