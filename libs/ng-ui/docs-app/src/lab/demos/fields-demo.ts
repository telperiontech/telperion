import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import '@telperion/elements/button';
import { type FieldMessages, FieldModule } from '@telperion/ng-ui/form/field';
import { Subject } from 'rxjs';

/** Fields whose label marker, hint and error come from their control's validators, in the language picked */
@Component({
	selector: 'lab-fields-demo',
	imports: [FieldModule, JsonPipe],
	schemas: [CUSTOM_ELEMENTS_SCHEMA],
	template: `
		<div class="lab-grid">
			<form class="lab-card" (tngValidSubmit)="submits.next($event)" (tngValueChange)="values.next($event)" [tuiFieldMessages]="messages()">
				<tui-field label="Language of the errors" compact>
					<select tui-field-input (change)="languages.next($any($event.target).value)">
						@for (language of languageNames; track language) {
							<option>{{ language }}</option>
						}
					</select>
				</tui-field>
				<tui-field label="Name" hint="At least 3 characters">
					<input name="name" ngModel required minlength="3" autocomplete="name" />
				</tui-field>
				<tui-field label="Email">
					<input type="email" name="email" ngModel required email autocomplete="email" />
				</tui-field>
				<tui-field label="Bio" hint="Optional, up to 80 characters">
					<textarea name="bio" ngModel maxlength="80" rows="2"></textarea>
				</tui-field>
				<div><tp-button type="submit" color="primary">Save</tp-button></div>
			</form>
			<div class="grid gap-3">
				<section class="lab-card" aria-label="Form value">
					<h3 class="lab-heading">Form value</h3>
					<pre class="lab-code">{{ value() | json }}</pre>
				</section>
				<section class="lab-card" aria-label="Saved">
					<h3 class="lab-heading">Saved</h3>
					@if (saved(); as saved) {
						<pre class="lab-code">{{ saved | json }}</pre>
					} @else {
						<p class="text-neutral-500">Nothing yet: submit the form.</p>
					}
				</section>
			</div>
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldsDemo {
	/** The texts by language; English needs none, as the fields have them */
	private static readonly messages: Readonly<Record<string, FieldMessages | null>> = {
		English: null,
		Türkçe: {
			required: 'Bu alan zorunlu',
			email: 'Geçerli bir e-posta adresi girin',
			minlength: 'En az {requiredLength} karakter girin',
			maxlength: 'En çok {requiredLength} karakter girin',
			labels: { error: 'Hata', hint: 'İpucu' },
		},
	};

	protected readonly languageNames = Object.keys(FieldsDemo.messages);
	protected readonly languages = new Subject<string>();
	readonly #language = toSignal(this.languages, { initialValue: 'English' });
	protected readonly messages = computed(() => FieldsDemo.messages[this.#language()]);

	protected readonly values = new Subject<object>();
	protected readonly value = toSignal(this.values, { initialValue: {} });

	/** Valid submits only: an invalid one shows every field's error instead */
	protected readonly submits = new Subject<object>();
	protected readonly saved = toSignal(this.submits, { initialValue: null });
}
