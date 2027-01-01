# @telperion/app-kit

Behaviours that apps share, whatever they look like: on the web, on a phone, on a desktop or in a game.

Each one keeps the state of one behaviour and draws nothing. It knows no framework and is built on [RxJS](https://rxjs.dev).

```bash
npm install @telperion/app-kit rxjs
```

| Import | What it is | Angular | React |
| --- | --- | --- | --- |
| [`@telperion/app-kit/action`](./src/action/README.md) | Work that can be started from several places, with one rule for overlapping starts and a state anyone can follow | `actionSignal` of [`ng-pack/action-signal`](../ng-pack/action-signal/README.md) | `useAction` of [`react-utils`](../react-utils/README.md) |
| [`@telperion/app-kit/draft`](./src/draft/README.md) | What somebody typed and has not saved, whether the place may be left, and a store that keeps the text | [`ng-pack/draft`](../ng-pack/draft/README.md) | |
| [`@telperion/app-kit/notices`](./src/notices/README.md) | Short messages that go by themselves, whatever they are: the list, the time, the order, and Undo | [`ng-pack/notices`](../ng-pack/notices/README.md) | `useNotices` of [`react-utils`](../react-utils/README.md) |
| [`@telperion/app-kit/session`](./src/session/README.md) | The session of an app: whether there is one, whose it is, why it ended, and one renewal for everybody who needs it | [`ng-pack/session`](../ng-pack/session/README.md) | `useSession` of [`react-utils`](../react-utils/README.md) |

```ts
import { action } from '@telperion/app-kit/action';
import { createDrafts, draft } from '@telperion/app-kit/draft';
import { createNotices, messages } from '@telperion/app-kit/notices';
import { createSession, storedSession } from '@telperion/app-kit/session';
```

Import a behaviour from its own path: then nothing of the others is loaded. `@telperion/app-kit` itself exports all of them.

## What belongs here

A behaviour belongs in this package when all of these are true:

- Apps on different platforms need it.
- It keeps a state, or decides what happens next.
- It has no look and knows no framework. What needs the DOM is a path of its own below the behaviour.

Moving data (`@telperion/messenger`, `@telperion/sse`), storing it (`@telperion/reactive-storage`) and loading micro frontends (`@telperion/mfe`) are tools with packages of their own.

## From `@telperion/action` and `@telperion/session`

Both moved here. The old packages only re-export these paths, so an app can use both names during the change:

| Old | New |
| --- | --- |
| `@telperion/action` | `@telperion/app-kit/action` |
| `@telperion/session` | `@telperion/app-kit/session` |
| `@telperion/session/http` | `@telperion/app-kit/session/http` |
