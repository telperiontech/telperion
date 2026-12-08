import type { DemoCopy } from '../demo-copy';

export const FORMS_COPY: DemoCopy = {
	title: 'A form without form code',
	code: `<form (tngValidSubmit)="create.run($event)" (tngValueChange)="values.next($event)" [tngResetOn]="create.succeeded">
  <input name="name" ngModel required minlength="3" />
  <fieldset tngCheckList name="collections" ngModel required>
    @for (collection of collectionNames; track collection) {
      <label><input type="checkbox" tngCheckOption [value]="collection" /> {{ collection }}</label>
    }
  </fieldset>
  <div tngModelArray="links" #links="tngModelArray">
    @for (link of links.items(); track link) {
      <fieldset tngModelItem>
        <input name="label" ngModel required /> <input name="url" ngModel required type="url" />
        <button type="button" (click)="links.remove(link)">Remove</button>
      </fieldset>
    }
    <button type="button" (click)="links.add({})">Add a link</button>
  </div>
</form>`,
};
