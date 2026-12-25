import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { sseStateSignal } from '@telperion/ng-pack/sse-client';

interface PageCreated {
	meta: { id: string };
	page_title: string;
	database: string;
}

@Component({
	selector: 'app-live-edits',
	changeDetection: ChangeDetectionStrategy.OnPush,
	template: `
		<h2>New wiki pages, live</h2>
		<p>Connection: {{ stream().status.type }}</p>
		<ol>
			@for (page of pages(); track page.id) {
				<li>{{ page.title }} <small>({{ page.wiki }})</small></li>
			} @empty {
				<li>Waiting for the next page…</li>
			}
		</ol>
	`,
	styles: `
		li {
			overflow-wrap: anywhere;
		}
	`,
})
export class LiveEdits {
	/** Wikimedia's public event stream. It opens and closes with the component and reconnects by itself. */
	protected readonly stream = sseStateSignal('https://stream.wikimedia.org/v2/stream/page-create', { keep: 8 });

	protected readonly pages = computed(() =>
		this.stream().events.map((event) => {
			const page: PageCreated = JSON.parse(event.data);

			return { id: page.meta.id, title: page.page_title.replaceAll('_', ' '), wiki: page.database };
		}),
	);
}
