# @telperion/ng-ui/pager

`PagerComponent` (selector `tui-pager`, standalone): previous and next buttons for a `PagedQuery` of
[`@telperion/ng-pack/pagination`](../../ng-pack/pagination/README.md), with where the list stands between
them (`Page 2 of 5 · 112 in all`).

```ts
import { PagerComponent } from '@telperion/ng-ui/pager';
```

```html
<tui-pager class="mt-4" [query]="query" [page]="members()" />
```

The buttons set `query.page`, so the `fetcherSignal` that reads `query.queryParams` loads that page. The summary
and the buttons' disabled states follow `page`, the `Page` the server answered (`null` before it did: one empty
page). The host is a `navigation` landmark; the summary is announced politely when it changes.

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `query` | `PagedQuery` | required | The query whose page the buttons set |
| `page` | `Pick<Page<unknown>, 'total' \| 'pageSize'> \| null` | required | The page the server answered |
| `label` | `string` | `'Pages'` | The navigation's accessible name |
| `previousLabel` | `string` | `'Previous'` | The text of the previous button |
| `nextLabel` | `string` | `'Next'` | The text of the next button |
| `summary` | `(summary: PagerSummary) => string` | `PagerComponent.summary` | Words `{ page, pageCount, total }` |

In another language:

```html
<tui-pager [query]="query" [page]="members()" label="Sayfalar" previousLabel="Önceki" nextLabel="Sonraki" [summary]="summary" />
```

```ts
protected readonly summary = ({ page, pageCount, total }: PagerSummary) => `Sayfa ${page} / ${pageCount} · toplam ${total}`;
```

Styled with Tailwind v4 utilities and the theme's `neutral` colour, like the fields; give the host classes for
its place (`class="mt-4"`).
