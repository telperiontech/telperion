import type { DemoCopy } from '../demo-copy';

export const FIELDS_COPY: DemoCopy = {
	title: 'Fields that read their control',
	code: `<form (tngValidSubmit)="submits.next($event)" (tngValueChange)="values.next($event)"
      [tuiFieldMessages]="messages()">
  <tui-field label="Name" hint="At least 3 characters">
    <input name="name" ngModel required minlength="3" />
  </tui-field>
  <tui-field label="Email">
    <input type="email" name="email" ngModel required email />
  </tui-field>
  <tui-field label="Bio" hint="Optional, up to 80 characters">
    <textarea name="bio" ngModel maxlength="80"></textarea>
  </tui-field>
  <tp-button type="submit" color="primary">Save</tp-button>
</form>`,
};
