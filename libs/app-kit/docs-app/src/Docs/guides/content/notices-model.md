<!-- demo: notices -->

## What a notice is

A model says it, in up to four functions. Only `from` is needed, and its types are the types of the list.

| | | Without it |
| --- | --- | --- |
| `from(input)` | makes a notice of what the app writes | |
| `lasts(notice)` | how long it stays, in milliseconds; `Infinity` until it is closed | 6 seconds |
| `key(notice)` | what makes two notices the same one | every notice is another one |
| `says(notice)` | what a screen reader reads: a text, `{ text, urgent }`, or `null` for nothing | it reads what the list shows |

```ts
interface AppNotice {
  level: 'done' | 'warning';
  textKey: string; // translated where it is drawn, so it changes with the language
  image?: string;
}

const notices = createNotices({
  from: (input: string | AppNotice): AppNotice => (typeof input === 'string' ? { level: 'done', textKey: input } : input),
  lasts: ({ level }) => (level === 'warning' ? 12_000 : 5_000),
  limit: 4,
});
```

`messages` is a model that is ready: `{ kind: 'success' | 'info' | 'error', text, action? }`, and a plain text is a success. An error stays until it is closed, a message with an action for 10 seconds, the others for 6. The same text is shown once, but never two with an action, because each undoes something else. Replace one of its functions with `{ ...messages, lasts: () => 8_000 }`. When you need other kinds, write a model of your own.

