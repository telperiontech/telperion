import type { DemoCopy } from '../demo-copy';

export const PAGER_COPY: DemoCopy = {
	title: 'A searchable, paged list',
	code: `<form role="search" (tngValueChange)="query.searches.next($event)">
  <tui-field label="Search"><input type="search" name="search" ngModel /></tui-field>
</form>
@for (member of members()?.items ?? []; track member.id) { <li>{{ member.name }}</li> }
<tui-pager [query]="query" [page]="members()" />

readonly query = new PagedQuery({ pageSize: 5 });
readonly members = fetcherSignal<Page<Member> | null>({
  url: 'api/members', queryParams: this.query.queryParams, fallback: null,
});`,
};
