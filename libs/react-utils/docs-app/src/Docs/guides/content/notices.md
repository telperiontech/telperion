## Notices of an app

"Saved", "Card declined", "Ada removed. Undo": short messages that go by themselves. The list, the time and the order are kept by [`@telperion/app-kit/notices`](https://www.npmjs.com/package/@telperion/app-kit), which has no framework in it. Two hooks draw it.

```tsx
import { createNotices, messages } from '@telperion/app-kit/notices';
import { useNoticeList } from '@telperion/react-utils/hooks/notice-list.hook';
import { useNotices } from '@telperion/react-utils/hooks/notices.hook';

export const notices = createNotices(messages);

/** Once in the app, next to the routes */
export function Toasts() {
  const list = useNotices(notices);
  const ref = useNoticeList(notices, { focusKey: 'F8' });

  return (
    <ol ref={ref} aria-label="Notices">
      {list.map(({ id, content: { kind, text, action } }) => (
        <li key={id} data-notice={id} className={kind}>
          {text}
          {action && <button type="button" onClick={() => { action.run(); notices.dismiss(id); }}>{action.label}</button>}
          <button type="button" onClick={() => notices.dismiss(id)} aria-label="Close">×</button>
        </li>
      ))}
    </ol>
  );
}
```

Create the notices outside of components, or with `useConstant`: the hooks need the same ones on every render. To show one, no hook is needed: call `notices.show('Saved')` anywhere.

`messages` is a model that is ready. For translated texts, images or other kinds write your own, see [What a notice is](https://github.com/telperiontech/telperion/tree/main/libs/app-kit/src/notices#what-a-notice-is).

## What the element does

`useNoticeList` returns a ref for the element that draws the notices. While that element is on the page:

- Time stops while the pointer is over it, the keyboard's focus is in it, or the page is hidden.
- A screen reader reads each new notice.
- Escape closes the notice the focus is in. The focus moves to the next one, and after the last back to where it came from.
- `focusKey` brings the focus to the list. There is none unless you name one.

Give each row the id of its notice as `data-notice`, and keep the element on the page while the list is empty: a screen reader reads only what is added to something it knows.

## Notices from actions

`noticesOf` says something each time a run of [`useAction`](/react-utils/guides/actions) ends. `success` and `failure` are both needed, and each is a notice, a function of the result, or `null` for nothing:

```tsx
const saving = useAction((user: User) => api.save(user));

useEffect(() => {
  const following = notices.follow(noticesOf(saving, {
    success: 'Saved',
    failure: ({ error }) => ({ kind: 'error', text: describe(error) }),
  }));

  return () => following.unsubscribe();
}, [saving.settled]); // the same on every render
```

It is followed while the component is mounted. When the save also leaves the page, show the notice in `after`, which is finished then too: `after: () => { notices.show('Saved'); navigate('/users'); }`.

## The time that is left

A progress bar is a CSS animation of `time.total` milliseconds that is paused while `time.endsAt` is `null`. Give it `time.round` as its `key`, so that it starts over when the notice is renewed. A counter asks for steps:

```tsx
function Countdown({ notice }: { notice: Notice<unknown> }) {
  const left = useObservable(useMemo(() => timeLeft(notice), [notice]), notice.time.left);

  return <>{Math.ceil(left / 1000)}</>;
}
```

## On a server

The list is empty there, and in the first render of the browser after it. Notices are for one person, and a server has many.
