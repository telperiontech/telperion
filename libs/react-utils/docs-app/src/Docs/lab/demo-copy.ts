import type { DemoName } from '../../demos';

/** What the docs page shows above a demo's frame: its title, and the gist of the code the frame runs */
export interface DemoCopy {
	title: string;
	code: string;
}

export const DEMO_COPY: Record<DemoName, DemoCopy> = {
	observable: {
		title: 'Streams as state',
		code: `const clicks$ = useConstant(() => new Subject<void>());
const count = useObservable(useConstant(() => clicks$.pipe(scan(total => total + 1, 0))), 0);

// In <Clock>: subscribed while mounted, unsubscribed on unmount
const seconds$ = useConstant(() => interval(1000).pipe(map(tick => tick + 1)));
const seconds = useObservable(seconds$, 0);
useSubscribe(seconds$, onTick, [seconds$, onTick]);`,
	},
	previous: {
		title: 'The previous render’s value',
		code: `const [count, setCount] = useState(0);
const previous = usePrevious(count); // undefined on the first render`,
	},
	interval: {
		title: 'A timer that cleans up',
		code: `function Ticker({ period }: { period: number }) {
  const [ticks, setTicks] = useState(0);

  // Restarts when period changes, cleared on unmount
  useInterval(period, () => setTicks(value => value + 1));

  return <p>{ticks} ticks</p>;
}`,
	},
	debounce: {
		title: 'An effect that waits for a pause',
		code: `const [query, setQuery] = useState('');

useDebouncedEffect(() => search(query), [query], 400);`,
	},
	fetch: {
		title: 'Search and add books',
		code: `const [query, setQuery] = useState('');
// Reloads on every query change, aborting the request still in flight
const [books, reload] = useAutoFetch<Book[], undefined, undefined, { q: string }>('api/books', { query: { q: query } }, [], [query]);

const addBook = useFetch<Book, { title: string }>('api/books', { method: 'POST' });
await addBook({ body: { title } }); // sent as JSON
await reload();`,
	},
	auth: {
		title: 'Three requests, one token refresh',
		code: `const [token, setToken] = useState(expiredToken);
const issueToken = useFetch<{ token: string }>('api/token', { method: 'POST' });
const refreshTokens = useCallback(
  () => issueToken().then(({ token }) => (setToken(token), token)),
  [issueToken],
);

<AuthFetchProvider token={token} refreshTokens={refreshTokens}>
  <Widgets />
</AuthFetchProvider>

// In <Widgets>: each request that gets a 401 waits for the same refresh, then retries
const loadProfile = useAuthFetch<Profile>('api/profile');
await Promise.all([loadProfile({}), loadProfile({}), loadProfile({})]);`,
	},
	storage: {
		title: 'One key, two components',
		code: `<LocalStorageContextProvider appName="react-utils-demo">
  <TodoEditor />
  <TodoSummary />
</LocalStorageContextProvider>

// In <TodoEditor>
const [todos = [], , { push, drop }] = useLocalStorage<string[]>('todos', 'items', []);
push('Write the docs');

// In <TodoSummary>: follows every change made through the same provider
const [todos = []] = useLocalStorage<string[]>('todos', 'items', []);`,
	},
	form: {
		title: 'A validated form',
		code: `const form = useRef<FormRef>(null);

<FormForwarded ref={form} defaultValues={{ name: '', email: '' }} onChange={setValue} onSubmit={setSubmitted}>
  <Field name="name" required render={({ field }) => <input {...field} />} />
  <Field name="email" rules={{ extend: ['required', 'email'] }} render={({ field }) => <input {...field} />} />
  <button>Submit</button>
</FormForwarded>

form.current?.setValue('email', 'ada@example.com');`,
	},
};
