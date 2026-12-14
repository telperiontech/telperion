## Pages of a list endpoint

`tui-pager` shows previous and next buttons with where the list stands between them: `Page 2 of 5 · 112 in all`. It works with two pieces of `@telperion/ng-pack`:

- `PagedQuery` (`@telperion/ng-pack/pagination`) holds the search (trimmed, debounced), the filters (the form's other values) and the page, which starts over at 1 with every new search and every changed filter, and gives `queryParams` for the request.
- `fetcherSignal` (`@telperion/ng-pack/fetcher-signal`) loads the page whenever those parameters change.

The buttons set the query's page; the summary and the disabled states follow the page the server answered.

```ts
@Component({
  imports: [FieldModule, PagerComponent],
  template: `
    <form role="search" (tngValueChange)="query.searches.next($event)">
      <tui-field label="Search"><input type="search" name="search" ngModel /></tui-field>
    </form>
    <ul>
      @for (member of members()?.items ?? []; track member.id) {
        <li>{{ member.name }}</li>
      }
    </ul>
    <tui-pager class="mt-4" [query]="query" [page]="members()" />
  `,
})
export class Members {
  protected readonly query = new PagedQuery({ pageSize: 5 });

  protected readonly members = fetcherSignal<Page<Member> | null>({
    url: '/api/members',
    queryParams: this.query.queryParams,
    fallback: null,
  });
}
```

The endpoint answers `?page&pageSize&search` with a `Page`: `{ items, total, page, pageSize }`. That is the shape `Page.of(…)` of `@telperion/nest-pack/pagination` serializes to, so a NestJS list endpoint fits without mapping.

<!-- demo: pager -->

## Another language

Give the labels and the summary's words:

```html
<tui-pager [query]="query" [page]="members()" label="Sayfalar" previousLabel="Önceki" nextLabel="Sonraki" [summary]="summary" />
```

```ts
protected readonly summary = ({ page, pageCount, total }: PagerSummary) => `Sayfa ${page} / ${pageCount} · toplam ${total}`;
```
