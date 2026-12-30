## The list

| | |
| --- | --- |
| `list$` | the notices, oldest first: now and after every change |
| `show(input)` | shows one |
| `follow(streams, { until })` | shows what streams emit |
| `dismiss(id)`, `clear()` | closes one; closes all, e.g. when somebody signs out |
| `holdWhile(held$)` | stops the time |
| `spoken$` | what a screen reader has to read; `null` without `says` |

- `limit` is 3. When the list is full, the notice with the **least time left** goes, and never the new one. So an error that stays is not pushed out by four times "Saved".
- A notice with the `key` of one in the list **renews** it: same place, same `id`, new content, new time. "Uploading" becomes "Uploaded".

### What an action has to say

`noticesOf(action, { success, failure })` gives the notices of an [`action`](https://github.com/telperiontech/telperion/tree/main/libs/app-kit/src/action), or of anything with its `settled`. Each is a notice, a function of the result (`{ input, value }` or `{ input, error }`), or `null` for nothing.

Both have to be there. Whether an error is a notice or belongs next to the form is a decision, and here it can be read. When your app always decides the same, say it once:

```ts
const told = <I, V>(action: Action<I, V>, success: string) => noticesOf(action, { success, failure: ({ error }) => asNotice(error) });

notices.follow([told(save, 'Saved'), told(rename, 'Renamed')]);
```

### How long it is followed

`follow` ends with its streams or with its subscription. The notices stay for their time then, because "Saved" is needed most when the page changes. For notices that make sense on one page only, `until` ends both:

```ts
notices.follow(stream$, { until: pageLeft$ });
```

**Undo needs somebody who does it.** An action that ends with its page cannot undo anything on the next one. Keep it in a place that lives longer, or use `until`.

