## A request function

`useFetch(url, request, deps)` returns a function that sends the request and resolves with the parsed response. The function stays the same between renders until one of `deps` changes (by default, the URL).

```tsx
import { useFetch } from '@telperion/react-utils/hooks/fetch/fetch.hook';

const saveUser = useFetch<User, Partial<User>, { id: number }>('/api/users/{id}', { method: 'PATCH' });

const user = await saveUser({ params: { id: 42 }, body: { name: 'Ada' } });
```

- **URL parameters**: `{name}` placeholders are filled from `params`, URL-encoded. A missing one throws.
- **Query**: `query` is appended as a search string.
- **Body**: a plain object or an array is sent as JSON with `Content-Type` and `Accept` set; a string, `Blob`, `ArrayBuffer`, typed array, `FormData`, `URLSearchParams` and `ReadableStream` go as they are.
- **Response**: a JSON response is parsed, anything else is read as text. A response that is not `ok` rejects with the `Response`, so `status` and the body are still there to read. Pass `handleResponse` to read it another way.

Every option of the hook can be overridden per call: the call's `params`, `query`, `body` and headers win over the hook's.

## Loading data with the component

`useAutoFetch(url, request, initial, reloadDeps)` sends the request on mount and again whenever one of `reloadDeps` changes. It returns `[value, reload, abort]`: the last response (`initial` until then), a function that sends the request again, and the abort of the request in flight. A new load aborts the one still in flight, so a slow answer to an old query never overwrites a newer one.

```tsx
const [books, reload] = useAutoFetch<Book[], undefined, undefined, { q: string }>('/api/books', { query: { q: query } }, [], [query]);
```

<!-- demo: fetch -->

Type a word and the server log shows a request per keystroke. The page aborted the earlier ones when the next began, so only the last query's answer reaches the list. The demo API runs in a Service Worker inside the demo frame and answers after 350 ms, as a real server would.

## Typing the request

The type parameters are, in order: the response, the body, the URL parameters and the query. The body defaults to `null`, the others to `undefined` (`null` in `useFetch`), so a request that sends `params` or `query` names their types.
