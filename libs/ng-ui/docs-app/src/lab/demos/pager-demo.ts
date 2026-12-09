import { ChangeDetectionStrategy, Component } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { PagedQuery, type Page } from '@telperion/ng-pack/pagination';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { PagerComponent } from '@telperion/ng-ui/pager';
import type { Member } from '../../demos';
import { ServerLog } from '../server-log';

/** A searchable list, five members a page: the pager sets the page, a new search starts over at 1 */
@Component({
	selector: 'lab-pager-demo',
	imports: [FieldModule, PagerComponent, ServerLog],
	template: `
		<div class="lab-grid">
			<section class="lab-card" aria-label="Members">
				<form role="search" (tngValueChange)="query.searches.next($event)">
					<tui-field label="Search" hint="Try “an” or “example”"><input type="search" name="search" ngModel autocomplete="off" /></tui-field>
				</form>
				<ul class="grid min-h-40 content-start gap-1">
					@for (member of members()?.items ?? []; track member.id) {
						<li class="flex flex-wrap items-baseline justify-between gap-2">
							<strong>{{ member.name }}</strong><span class="text-xs text-neutral-500">{{ member.role }}</span>
						</li>
					} @empty {
						<li class="text-neutral-500">{{ members() ? 'No one matches.' : 'Loading…' }}</li>
					}
				</ul>
				<tui-pager [query]="query" [page]="members()" />
			</section>
			<lab-server-log />
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagerDemo {
	protected readonly query = new PagedQuery({ pageSize: 5 });

	protected readonly members = fetcherSignal<Page<Member> | null>({
		url: 'api/members',
		queryParams: this.query.queryParams,
		fallback: null,
	});
}
