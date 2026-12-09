import type { DemoCopy } from '../demo-copy';

export const CHECKS_COPY: DemoCopy = {
	title: 'A checkbox, a list and a choice',
	code: `<tui-choice-field label="Plan">
  @for (plan of plans; track plan) {
    <label><input type="radio" name="plan" ngModel [value]="plan" required /> {{ plan }}</label>
  }
</tui-choice-field>
<tui-check-group label="Teams" hint="Up to two" name="teams" ngModel required maxlength="2">
  @for (team of teams; track team) {
    <tui-check-field [label]="team"><input type="checkbox" tngCheckOption [value]="team" /></tui-check-field>
  }
</tui-check-group>
<tui-check-field label="I accept the terms">
  <input type="checkbox" name="terms" ngModel required />
</tui-check-field>`,
};
