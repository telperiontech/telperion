import type { DemoCopy } from '../demo-copy';

export const FORM_COPY: DemoCopy = {
	title: 'Invite a member',
	code: `<form (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">
  <tui-field label="Name"><input name="name" ngModel required minlength="2" /></tui-field>
  <tui-field label="Email" [messages]="{ taken: '{value} is already a member' }">
    <input type="email" name="email" ngModel required email
           [tngRejectValue]="takenEmails()" tngRejectValueAs="taken" />
  </tui-field>
  <tui-choice-field label="Role"> <!-- radios: viewer, editor, owner --> </tui-choice-field>
  <tui-check-group label="Teams" name="teams" ngModel required> <!-- tngCheckOption boxes --> </tui-check-group>
  <tp-button type="submit" color="primary" [disabled]="invite.pending()">Invite</tp-button>
</form>

readonly invite = actionSignal({
  request: (invite: MemberInvite, { http }) => http.post<Member>('api/members', invite),
});

// The addresses the server refused with 409
readonly takenEmails = foldActions<readonly string[]>([], [
  onFailure(this.invite, (emails, error, { email }) => (isConflict(error) ? [...emails, email] : emails)),
]);`,
};
