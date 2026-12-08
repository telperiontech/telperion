# @telperion/ng-pack/pagination

The client side of a paged list endpoint that takes `PageQuery` and answers `Page` of
[`@telperion/nest-pack/pagination`](../../nest-pack/README.md): `?page=2&pageSize=25&search=ada` →
`{ items, total, page, pageSize }`.

```typescript
import { PagedQuery, type Page, type PageQuery } from '@telperion/ng-pack/pagination';
```

## `PagedQuery`

The query of a paged list: the search a form types (trimmed, debounced, an empty one left out) and the page,
which starts over at 1 with every new search. Feed `searches` from the search form, let a pager set `page`
(`tui-pager` of [`@telperion/ng-ui/pager`](../../ng-ui/pager/README.md)), and give `queryParams` to
`fetcherSignal`. Create it in an injection context (a field initializer), or pass an `injector`.

```typescript
@Component({
  imports: [FieldModule, PagerComponent],
  template: `
    <form role="search" (tngValueChange)="query.searches.next($event)">
      <tui-field label="Search"><input type="search" name="search" ngModel autocomplete="off"></tui-field>
    </form>
    @for (member of members()?.items ?? []; track member.id) {
      <li>{{ member.name }}</li>
    }
    <tui-pager class="mt-4" [query]="query" [page]="members()" />
  `,
})
export class MembersPage {
  protected readonly query = new PagedQuery();

  protected readonly members = fetcherSignal<Page<Member> | null>({
    url: '/api/members',
    queryParams: this.query.queryParams,
    fallback: null,
  });
}
```

| Member | Type | Description |
| --- | --- | --- |
| `new PagedQuery(options?)` | | `pageSize` (default 25, nest-pack's default), `debounce` in ms (default 300), `injector` |
| `searches` | `Subject<PageSearch>` | The search form's values, `{ search?: string \| null }`: `(tngValueChange)="query.searches.next($event)"` |
| `search` | `Signal<string>` | The trimmed search once typing pauses; `''` for none |
| `page` | `WritableSignal<number>` | The page to show, from 1; a new search sets it back to 1 (`linkedSignal`) |
| `pageSize` | `number` | The items per page |
| `query` | `Signal<PageQuery>` | `{ page, pageSize, search? }`, the search left out when empty |
| `queryParams` | `Signal<Record<string, string>>` | `query` as strings, for `fetcherSignal`'s `queryParams` |
| `PagedQuery.pageCount(page)` | `number` | The number of pages of a `Page` (`total` / `pageSize`), 1 for an empty list and for `null` |

## `Page<T>` and `PageQuery`

The JSON shapes of nest-pack's `Page` and `PageQuery` classes. ng-pack does not import nest-pack, whose classes
bring NestJS and class-validator along, so these interfaces mirror what those classes serialize to.

| Type | Fields |
| --- | --- |
| `Page<T>` | `items: T[]`, `total` (all matching items), `page` (from 1), `pageSize` |
| `PageQuery` | `page`, `pageSize`, `search?` |
