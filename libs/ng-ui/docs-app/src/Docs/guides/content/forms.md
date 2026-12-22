## One import, no form code

`FieldModule` exports the fields together with `FormsModule` and the directives of `@telperion/ng-pack/forms`. The form's logic stays in the template: the controls are plain `ngModel`s with a `name`, and the component only receives the form's value.

| Directive | What it does |
| --- | --- |
| `(tngValidSubmit)` | Emits the value on a valid submit; marks every control as touched (so each field shows its error) and on an invalid submit focuses the first invalid control |
| `(tngValueChange)` | Emits the value on every change, for forms that drive something as they are edited |
| `[tngResetOn]` | Resets the form when an observable emits, e.g. once a save succeeded |
| `[tngRejectValue]` | Refuses given values, e.g. those the server said are taken, as a validation error of the field |
| `[tngValidators]` | Applies a list of validator functions to a control or a group |
| `tngModelArray` / `tngModelItem` | Rows of controls whose value is an array |
| `tngCheckList` / `tngCheckOption` | A list of checked values (built into `tui-check-group`) |

## Submit to an action

Hand the valid value to an `actionSignal` of `@telperion/ng-pack/action-signal`. Its `pending`, `message` and `succeeded` drive the button, the error and the reset; the component sets nothing:

```ts
@Component({
  imports: [FieldModule],
  template: `
    <form (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">
      <tui-field label="Email"><input type="email" name="email" ngModel required email /></tui-field>
      <tui-choice-field label="Role">
        <label><input type="radio" name="role" ngModel value="viewer" required /> Viewer</label>
        <label><input type="radio" name="role" ngModel value="editor" /> Editor</label>
      </tui-choice-field>
      <button type="submit" [disabled]="invite.pending()">Invite</button>
      @if (invite.message(); as message) { <p role="alert">{{ message }}</p> }
    </form>
  `,
})
export class InviteForm {
  protected readonly invite = actionSignal({
    request: (invite: MemberInvite, { http }) => http.post<Member>('/api/members', invite),
  });
}
```

<!-- demo: form -->

## Errors only the server knows

A value the server refused becomes an error of its field: collect the refused values from the action's failures and give them to `[tngRejectValue]`. The error goes once the value is edited. The demo above does it for an address that is a member already.

```ts
readonly takenEmails = foldActions<readonly string[]>([], [
  onFailure(this.invite, (emails, error, { email }) => (isConflict(error) ? [...emails, email] : emails)),
]);
```

```html
<tui-field label="Email" [messages]="{ taken: '{value} is already a member' }">
  <input type="email" name="email" ngModel required email [tngRejectValue]="takenEmails()" tngRejectValueAs="taken" />
</tui-field>
```

Show other failures (no connection, a 500) next to the form: the user should be able to send the same value again.

## Rows

`tngModelArray` turns repeated `tngModelItem` groups into an array, and keeps their identity while rows are added and removed. Start it from data with `[tngModelArrayItems]`:

```html
<div tngModelArray="links" [tngModelArrayItems]="profile().links" #links="tngModelArray">
  @for (link of links.items(); track link) {
    <fieldset tngModelItem class="flex gap-2">
      <tui-field label="Label"><input name="label" [ngModel]="link.label" required /></tui-field>
      <tui-field label="URL"><input name="url" type="url" [ngModel]="link.url" required pattern="https?://.+" /></tui-field>
      <button type="button" (click)="links.remove(link)">Remove</button>
    </fieldset>
  }
  <button type="button" (click)="links.add({ label: '', url: '' })">Add a link</button>
</div>
<!-- the form's value: { links: [{ label, url }, …] } -->
```

## Editing existing data

Bind initial values one way with `[ngModel]`, and reset to them with `tngResetTo="model"`; the template still owns the controls. See [`@telperion/ng-pack/forms`](/ng-pack/guides/forms) for the directives in depth.
