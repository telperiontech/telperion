import { ChangeDetectionStrategy, Component } from '@angular/core';
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';

import { LiveEdits } from './live-edits';
import { Settings } from './settings';

@Component({
	selector: 'app-root',
	imports: [LiveEdits, Settings],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { '[style.color-scheme]': 'theme() ?? "light"' },
	template: `
		<h1>Hello, {{ name() || 'stranger' }}</h1>
		<app-settings />
		<app-live-edits />
	`,
	styles: `
		:host {
			display: block;
			min-height: 100vh;
			box-sizing: border-box;
			padding: 2rem max(1rem, 50vw - 17rem);
			background: Canvas;
			color: CanvasText;
		}
	`,
})
export class App {
	/** The same items as in Settings: a change there shows up here, and in every other tab. */
	protected readonly name = localStorageSignal<string>('settings', 'user.name');
	protected readonly theme = localStorageSignal<string>('settings', 'theme');
}
