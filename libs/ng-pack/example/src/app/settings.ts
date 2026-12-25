import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';

@Component({
	selector: 'app-settings',
	imports: [FormsModule],
	changeDetection: ChangeDetectionStrategy.OnPush,
	template: `
		<h2>Settings in localStorage</h2>
		<p>Reload the page, or open it in a second tab and change something there.</p>

		<label>
			Name
			<input name="name" [ngModel]="name()" (ngModelChange)="name.set($event)" />
		</label>
		<label>
			Theme
			<select name="theme" [ngModel]="theme() ?? 'light'" (ngModelChange)="theme.set($event)">
				<option value="light">Light</option>
				<option value="dark">Dark</option>
			</select>
		</label>
		<button type="button" (click)="name.delete()">Forget my name</button>
	`,
	styles: `
		label {
			display: grid;
			gap: 0.25rem;
			margin-bottom: 0.75rem;
		}

		input,
		select,
		button {
			font: inherit;
			padding: 0.4rem 0.7rem;
		}
	`,
})
export class Settings {
	protected readonly name = localStorageSignal<string>('settings', 'user.name');
	protected readonly theme = localStorageSignal<string>('settings', 'theme');
}
