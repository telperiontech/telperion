# @telperion/ng-pack/pagination

The client side of a paged list endpoint that takes `PageQuery` and answers `Page` of
[`@telperion/nest-pack/pagination`](../../nest-pack/README.md): `?page=2&pageSize=25&search=ada` →
`{ items, total, page, pageSize }`.

```typescript
import { PagedQuery, type Page, type PageQuery } from '@telperion/ng-pack/pagination';
```

## `PagedQuery`

The query of a paged list: the search a form types (trimmed, debounced, an empty one left out), the filters
the form's other controls choose, and the page, which starts over at 1 with every new search and every changed
filter. Feed `searches` from the form, let a pager set `page`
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
| `new PagedQuery<F>(options?)` | | `pageSize` (default 25, nest-pack's default), `debounce` in ms (default 300), `filters` (maps the form's values to the filters, default: as they are), `injector` |
| `searches` | `Subject<PageSearch & Partial<F>>` | The form's values, `{ search?: string \| null }` and the filters: `(tngValueChange)="query.searches.next($event)"` |
| `search` | `Signal<string>` | The trimmed search once typing pauses; `''` for none |
| `filters` | `Signal<Record<string, string>>` | The filters as query parameters, as soon as one changes; the empty ones left out |
| `page` | `WritableSignal<number>` | The page to show, from 1; a new search or a changed filter sets it back to 1 (`linkedSignal`) |
| `pageSize` | `number` | The items per page |
| `query` | `Signal<PageQuery>` | `{ page, pageSize, search? }`, the search left out when empty; without the filters |
| `queryParams` | `Signal<Record<string, string>>` | `query` and `filters` as strings, for `fetcherSignal`'s `queryParams` |
| `PagedQuery.pageCount(page)` | `number` | The number of pages of a `Page` (`total` / `pageSize`), 1 for an empty list and for `null` |

### Filters

A list with filters (a status select, a checkbox) puts their controls into the same form: every value of the
form other than `search` is a filter, for an endpoint whose query class extends nest-pack's `PageQuery` with
them. Name the filters in the type argument to type `searches`.

```typescript
@Component({
  imports: [FieldModule, PagerComponent],
  template: `
    <form role="search" (tngValueChange)="query.searches.next($event)">
      <tui-field label="Search"><input type="search" name="search" ngModel autocomplete="off"></tui-field>
      <tui-field label="Status">
        <select name="status" [ngModel]="null">
          <option [ngValue]="null">any</option>
          <option value="active">active</option>
          <option value="invited">invited</option>
        </select>
      </tui-field>
      <label><input type="checkbox" name="archived" [ngModel]="false"> Archived only</label>
    </form>
    <tui-pager [query]="query" [page]="members()" />
  `,
})
export class MembersPage {
  protected readonly query = new PagedQuery<{ status: 'active' | 'invited' | null; archived: boolean }>();

  // ?page=1&pageSize=25&search=ada&status=active&archived=true
  protected readonly members = fetcherSignal<Page<Member> | null>({ url: '/api/members', queryParams: this.query.queryParams, fallback: null });
}
```

- **A changed filter starts over at page 1**, like a new search, so a reader on page 3 does not land on an empty page. The same filters (while the search is typed, say) keep the page.
- **Filters are not debounced.** A select or a checkbox changes the list at once; only the typed search waits for `debounce`. A text input among the filters is therefore sent with every keystroke: keep free text in `search`.
- **Empty filters are left out**: `null`, `undefined`, `''` and `false`. Every other value is sent as `String(value)`, so a checked checkbox is `archived=true` and `0` stays `0`.
- **`filters` maps what is not a query parameter as it is**: another name, a date, a list. It gets the form's values without `search` and returns the filters; the same rule for empty values applies to what it returns.
- A filter can not be named `page`, `pageSize` or `search`: those stay the query's own.

```typescript
protected readonly query = new PagedQuery<{ from: Date | null; tags: string[] }>({
  filters: ({ from, tags = [] }) => ({ since: from?.toISOString().slice(0, 10), tags: tags.join(',') }),
});
```

## `Page<T>` and `PageQuery`

The JSON shapes of nest-pack's `Page` and `PageQuery` classes. ng-pack does not import nest-pack, whose classes
bring NestJS and class-validator along, so these interfaces mirror what those classes serialize to.

| Type | Fields |
| --- | --- |
| `Page<T>` | `items: T[]`, `total` (all matching items), `page` (from 1), `pageSize` |
| `PageQuery` | `page`, `pageSize`, `search?` |
