import type { DemoCopy } from '../demo-copy';

export const STORAGE_COPY: DemoCopy = {
	title: 'One key, two components',
	code: `// The editor: each change is an action run that writes the key
readonly todos = localStorageSignal<string[]>('todos', 'items');
readonly push = actionSignal({ request: async (todo: string) => this.todos.set([...(this.todos() ?? []), todo]) });

// Another component: the same key, read
readonly count = computed(() => this.#todos()?.length ?? 0);

<form (tngValidSubmit)="push.run($event.todo)" [tngResetOn]="push.succeeded">
  <input name="todo" ngModel required />
</form>`,
};
