import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { ResetOnDirective, ValidSubmitDirective } from '@telperion/ng-pack/forms';
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';
import { STORAGE_APP_NAME } from '../lab-config';

/** Adds and removes list items: each change is a run of an action that writes the storage signal */
@Component({
	selector: 'lab-todo-editor',
	imports: [FormsModule, ValidSubmitDirective, ResetOnDirective],
	template: `
		<section class="lab-card">
			<h3>Editor</h3>
			<form class="lab-row" (tngValidSubmit)="push.run($event.todo)" [tngResetOn]="push.succeeded">
				<input name="todo" ngModel required class="lab-input" placeholder="New item" aria-label="New item" />
				<button type="submit" class="lab-button">Push</button>
			</form>
			<ul class="lab-list">
				@for (todo of todos() ?? []; track $index) {
					<li class="lab-row">
						<span>{{ todo }}</span>
						<button type="button" class="lab-button lab-button-quiet" (click)="drop.run($index)">Drop</button>
					</li>
				}
			</ul>
		</section>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodoEditor {
	protected readonly todos = localStorageSignal<string[]>('todos', 'items');
	protected readonly push = actionSignal({ request: async (todo: string) => this.todos.set([...(this.todos() ?? []), todo]) });
	protected readonly drop = actionSignal({
		request: async (index: number) => this.todos.set((this.todos() ?? []).filter((_, position) => position !== index)),
	});
}

/** Reads the same key: it follows the editor's changes, and a new instance reads what was saved */
@Component({
	selector: 'lab-todo-summary',
	template: `
		<section class="lab-card">
			<h3>Another component</h3>
			<p class="lab-value">{{ count() }} items</p>
			<p class="lab-muted">
				The <code>items</code> property of <code>localStorage["{{ item }}"]</code>
			</p>
		</section>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodoSummary {
	protected readonly item = `${STORAGE_APP_NAME}/todos`;
	readonly #todos = localStorageSignal<string[]>('todos', 'items');
	protected readonly count = computed(() => this.#todos()?.length ?? 0);
}

/** Two components share one storage key; showing the second again creates it anew */
@Component({
	selector: 'lab-storage-demo',
	imports: [TodoEditor, TodoSummary],
	template: `
		<div class="lab-grid">
			<lab-todo-editor />
			@if (shown()) {
				<lab-todo-summary />
			}
		</div>
		<label class="lab-row lab-footer lab-muted">
			<input type="checkbox" [checked]="shown()" (change)="shown.set($any($event.target).checked)" />
			Show the second component (unchecking destroys it; checking creates a new one, which reads the saved list)
		</label>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorageDemo {
	/** Whether the second component exists */
	protected readonly shown = signal(true);
}
