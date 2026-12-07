## useConstant

A value created on the first render and kept for the component's lifetime. Pass a function to create it lazily: streams, subjects and class instances are created once, not on every render.

```tsx
const clicks$ = useConstant(() => new Subject<MouseEvent>());
```

## usePrevious

The value its argument had on the previous render, `undefined` on the first one. Useful to compare: did the value go up or down, did the route change?

<!-- demo: previous -->

## useObjectMemo

Keeps the same object as long as a new one serializes to the same JSON. Pass objects built during render to hooks that compare their dependencies by reference. A changed object is taken over in an effect, so it arrives one render later.

```tsx
const filters = useObjectMemo({ status, tags });

useEffect(() => load(filters), [filters]); // runs only when the content changes
```

## useInterval

Runs a callback every `time` milliseconds while the component is mounted. A new `time`, or a change of the optional `deps`, restarts the interval.

<!-- demo: interval -->

## useDebouncedEffect

An effect that runs once its dependencies stop changing for `time` milliseconds (180 by default). Search boxes, autosave and resize handlers send one request instead of one per keystroke. The effect may return a cleanup, as a `useEffect` effect does.

<!-- demo: debounce -->

## useUniqueId

An ID created once per component instance, unique on the page: for `id` and `htmlFor`, ARIA references and keys. With a prefix it returns a string, without one a number.

```tsx
const id = useUniqueId('email-');

<label htmlFor={id}>Email</label>
<input id={id} />
```
