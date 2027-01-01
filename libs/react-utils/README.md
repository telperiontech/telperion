# @telperion/react-utils

[![npm version](https://img.shields.io/npm/v/@telperion/react-utils.svg)](https://www.npmjs.com/package/@telperion/react-utils)
[![npm downloads](https://img.shields.io/npm/dm/@telperion/react-utils.svg)](https://www.npmjs.com/package/@telperion/react-utils)

React hooks and components for fetching, forms and reactive storage.

**Documentation:** [open-source.telperion.tr/react-utils](https://open-source.telperion.tr/react-utils): guides with live demos, and the API reference.

> Formerly published as `@thalesrc/react-utils`. Replace the dependency and the `@thalesrc/react-utils` imports with `@telperion/react-utils`: the API is the same.

## Installation

```bash
npm install @telperion/react-utils
```

It uses the React of your app: version 18 or later, also in React Native. Before 2.0 it installed React 18.3.1 of its own, which broke its hooks in an app on another version ("Invalid hook call").

Import from the sub-path of the module you need, e.g. `@telperion/react-utils/hooks/previous.hook`.

## Actions

`useAction` binds an action of [`@telperion/app-kit/action`](https://www.npmjs.com/package/@telperion/app-kit) to a component: work started by a press, a submit or a stream, with one rule for overlapping starts and its state for the render. A double press sends one request.

```tsx
import { useAction } from '@telperion/react-utils/hooks/action.hook';

function RemoveButton({ teamId, user }: { teamId: string; user: User }) {
  const removing = useAction((userId: string) => api.removeMember(teamId, userId), { after: () => members.reload() });

  return (
    <>
      <button disabled={removing.pending} onClick={() => removing.run(user.id)}>Remove</button>
      {removing.error !== null && <p role="alert">{describe(removing.error)}</p>}
    </>
  );
}
```

- **State:** `pending`, `inputs`, `value`, `error`, `result`. **Methods:** `run`, `call`, `cancel`, `reset`. **Streams:** `started`, `succeeded`, `failed`, `settled`.
- **No `useCallback`:** `work`, `by` and `after` are taken from the latest render when the action calls them. `strategy` is read once, on the first render.
- **`runs`** is followed while the component is mounted, and anew when it changes: pass a stable Observable.
- **Unmounting cancels.** An Observable is unsubscribed and `signal` is aborted. A Promise that does not listen to `signal` finishes in the background and its outcome is dropped.

See [Actions](https://open-source.telperion.tr/react-utils/guides/actions).

## Session

`useSession` is the state of a session of [`@telperion/app-kit/session`](https://www.npmjs.com/package/@telperion/app-kit): `unknown` until it is known (and on a server), then `active` or `none`. Its methods are on the session.

```tsx
import { useSession } from '@telperion/react-utils/hooks/session.hook';

function App() {
  const account = useSession(session);

  if (account.status === 'unknown') return <Splash error={account.error} onRetry={session.retry} />;

  return account.status === 'active' ? <Home user={account.data.user} /> : <SignIn ended={account.ended} />;
}
```

## Notices

`useNotices` is the list of the notices of [`@telperion/app-kit/notices`](https://www.npmjs.com/package/@telperion/app-kit), short messages that go by themselves, such as "Saved". `useNoticeList` gives the element that draws them its behaviour: time stops while somebody reads, Escape closes, and a screen reader reads each new one.

```tsx
import { createNotices, messages } from '@telperion/app-kit/notices';
import { useNoticeList } from '@telperion/react-utils/hooks/notice-list.hook';
import { useNotices } from '@telperion/react-utils/hooks/notices.hook';

const notices = createNotices(messages);

function Toasts() {
  const list = useNotices(notices);
  const ref = useNoticeList(notices);

  return (
    <ol ref={ref} aria-label="Notices">
      {list.map(({ id, content }) => <li key={id} data-notice={id}>{content.text}</li>)}
    </ol>
  );
}

notices.show('Saved'); // from anywhere
```

See [Notices](https://open-source.telperion.tr/react-utils/guides/notices).

## Fetching

`useAutoFetch` loads data with the component and again when a dependency changes. A new load aborts the one still in flight, so a slow answer to an old query never overwrites a newer one.

```tsx
import { useAutoFetch } from '@telperion/react-utils/hooks/fetch/auto-fetch.hook';

function Books({ search }: { search: string }) {
  const [books, reload] = useAutoFetch<Book[], undefined, undefined, { q: string }>('/api/books', { query: { q: search } }, [], [search]);

  return (
    <>
      <button onClick={() => reload()}>Reload</button>
      <ul>{books.map((book) => <li key={book.id}>{book.title}</li>)}</ul>
    </>
  );
}
```

`useFetch` returns a function that sends the request when you call it, with URL parameters, a query and a JSON body. See [Fetching](https://open-source.telperion.tr/react-utils/guides/fetching).

### With a bearer token

Below an `AuthFetchProvider`, `useAuthFetch` and `useAuthAutoFetch` add the token to every request. When it has expired they refresh it and send the request once more; requests that fail together wait for the same refresh.

```tsx
import AuthFetchProvider from '@telperion/react-utils/hooks/auth-fetch/AuthFetch.context';

<AuthFetchProvider token={token} refreshTokens={refreshTokens}>
  <App />
</AuthFetchProvider>
```

See [Auth fetch](https://open-source.telperion.tr/react-utils/guides/auth-fetch).

## Forms

`Form` and `Field` sit on top of [`react-hook-form`](https://react-hook-form.com). Validation rules can be given by name, and `onSubmit` is called only with a valid value.

```tsx
import Field from '@telperion/react-utils/form/Field';
import Form from '@telperion/react-utils/form/Form';

<Form defaultValues={{ email: '' }} onSubmit={(value) => save(value)}>
  <Field
    name="email"
    rules={['required', 'email']}
    render={({ field, fieldState }) => (
      <label>
        Email <input {...field} />
        {fieldState.error?.message}
      </label>
    )}
  />
  <button>Save</button>
</Form>
```

See [Forms](https://open-source.telperion.tr/react-utils/guides/forms).

## Reactive storage

A key of `localStorage` or `sessionStorage` as React state, built on [`@telperion/reactive-storage`](https://www.npmjs.com/package/@telperion/reactive-storage). Every component that reads the key sees the change.

```tsx
import { LocalStorageContextProvider, useLocalStorage } from '@telperion/react-utils/storage/local-storage';

function ThemeButton() {
  const [theme, setTheme] = useLocalStorage<'light' | 'dark'>('settings', 'theme', 'light');

  return <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme}</button>;
}

<LocalStorageContextProvider appName="my-app">
  <ThemeButton />
</LocalStorageContextProvider>
```

See [Storage](https://open-source.telperion.tr/react-utils/guides/storage).

## Observables

`useObservable` keeps the latest value of an RxJS Observable in state, and `useSubscribe` runs a side effect per value. Both end their subscription with the component.

```tsx
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { interval, map } from 'rxjs';

function Clock() {
  const now = useObservable(useConstant(() => interval(1000).pipe(map(() => new Date()))), new Date());

  return <time>{now.toLocaleTimeString()}</time>;
}
```

See [Observables](https://open-source.telperion.tr/react-utils/guides/observables).

## Small hooks

| Hook | What it does |
| --- | --- |
| `useConstant` | A value created once, on the first render |
| `usePrevious` | The value of the previous render |
| `useObjectMemo` | The same object as long as its content is the same |
| `useInterval` | Runs a callback at a fixed interval |
| `useDebouncedEffect` | An effect that runs once its dependencies stop changing |
| `useExistingPromiseCall` | Concurrent calls share one pending promise |
| `useUniqueId` | An ID created once per component instance |

See [Small hooks](https://open-source.telperion.tr/react-utils/guides/small-hooks).

## Development

```bash
nx build react-utils   # build the library
```

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](./LICENSE) © Telperion Technology
