import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { EntriesPipe, KeysPipe, ObserveSizeDirective, TimesPipe, UnlessDirective } from '@telperion/ng-pack/common';
import { scan, Subject } from 'rxjs';

/**
 * The common pipes and directives on one page: a repeat count, the entries and keys of a `Map`, an
 * inverted `@if` with an else template, and an element's size as signals.
 */
@Component({
	selector: 'lab-templates-demo',
	imports: [TimesPipe, EntriesPipe, KeysPipe, UnlessDirective, ObserveSizeDirective],
	template: `
		<div class="lab-grid">
			<section class="lab-card">
				<h3>times</h3>
				<label class="lab-label">
					Rating {{ rating() }}
					<input #range type="range" min="0" max="5" [value]="rating()" (input)="rating.set(range.valueAsNumber)" />
				</label>
				<p class="lab-stars" aria-hidden="true">
					@for (star of rating() | times; track star) {
						<span>★</span>
					}
				</p>
			</section>

			<section class="lab-card">
				<h3>entries, keys, tngUnless</h3>
				<ul class="lab-list">
					@for (entry of stock() | entries; track entry.key) {
						<li class="lab-row">
							<span>{{ entry.key }}</span>
							<span class="lab-muted">× {{ entry.value }}</span>
							<button type="button" class="lab-button lab-button-quiet" (click)="takes.next(entry.key)">Take one</button>
						</li>
					}
				</ul>
				<p *tngUnless="(stock() | keys).length; else inStock" class="lab-muted">Sold out.</p>
				<ng-template #inStock><p class="lab-muted">In stock: {{ (stock() | keys).join(', ') }}</p></ng-template>
			</section>

			<section class="lab-card">
				<h3>tngObserveSize</h3>
				<textarea class="lab-input lab-resizable" tngObserveSize #size="tngObserveSize" aria-label="Resize me">Drag the corner</textarea>
				<p><code>{{ size.inlineSize() }} × {{ size.blockSize() }}</code> px</p>
			</section>
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplatesDemo {
	private static readonly initialStock = new Map([
		['Apples', 2],
		['Pears', 1],
	]);

	/** The stock after one of `item` is taken: an item that runs out leaves the map */
	private static take(stock: Map<string, number>, item: string): Map<string, number> {
		return new Map([...stock].map(([name, count]) => [name, count - Number(name === item)] as const).filter(([, count]) => count > 0));
	}

	protected readonly rating = signal(3);
	protected readonly takes = new Subject<string>();
	protected readonly stock = toSignal(this.takes.pipe(scan(TemplatesDemo.take, TemplatesDemo.initialStock)), { initialValue: TemplatesDemo.initialStock });
}
