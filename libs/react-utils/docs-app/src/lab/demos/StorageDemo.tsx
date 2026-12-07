import { useState } from 'react';
import { LocalStorageContextProvider, useLocalStorage } from '@telperion/react-utils/storage/local-storage';

/** The demo's localStorage namespace, on the lab's own origin */
const APP_NAME = 'react-utils-demo';

/** Adds and removes list items with the hook's `push` and `drop` */
function TodoEditor() {
	const [todos = [], , { push, drop }] = useLocalStorage<string[]>('todos', 'items', []);

	return (
		<section className="lab-card">
			<h3>Editor</h3>
			<form
				className="lab-row"
				onSubmit={(event) => {
					event.preventDefault();
					void push(String(new FormData(event.currentTarget).get('todo')));
					event.currentTarget.reset();
				}}
			>
				<input name="todo" required className="lab-input" placeholder="New item" aria-label="New item" />
				<button className="lab-button">Push</button>
			</form>
			<ul className="lab-list">
				{todos.map((todo, index) => (
					<li key={`${index}-${todo}`} className="lab-row">
						<span>{todo}</span>
						<button type="button" className="lab-button lab-button-quiet" onClick={() => void drop(todo)}>
							Drop
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}

/** Reads the same key: it follows the editor's changes through the shared storage */
function TodoSummary() {
	const [todos = []] = useLocalStorage<string[]>('todos', 'items', []);

	return (
		<section className="lab-card">
			<h3>Another component</h3>
			<p className="lab-value">{todos.length} items</p>
			<p className="lab-muted">
				Saved as <code>localStorage["{APP_NAME}/todos"]</code>
			</p>
		</section>
	);
}

/** Two components share one storage key; remounting the provider reads the saved value back */
export function StorageDemo() {
	const [generation, setGeneration] = useState(1);

	return (
		<>
			<LocalStorageContextProvider key={generation} appName={APP_NAME}>
				<div className="lab-grid">
					<TodoEditor />
					<TodoSummary />
				</div>
			</LocalStorageContextProvider>
			<div className="lab-row lab-footer">
				<button type="button" className="lab-button lab-button-quiet" onClick={() => setGeneration((value) => value + 1)}>
					Remount the provider
				</button>
				<span className="lab-muted">A new storage instance, reading what was saved (mounted {generation}×)</span>
			</div>
		</>
	);
}
