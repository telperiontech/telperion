import { Component, input } from "@angular/core";

/**
 * Labelled group of `tui-check-field`s: a fieldset whose legend looks like the label of a
 * `tui-field`, with an optional hint under the group.
 *
 * The group's hint replaces the hints of its checkboxes: their info line (and its height) is hidden
 * unless one shows an error, so the checkboxes sit close together.
 *
 * It holds no control of its own. Put `ngModelGroup` on it to collect its checkboxes under one key:
 *
 * ```html
 * <tui-check-group label="Deploy" hint="Once the version is published" ngModelGroup="deploy">
 *   <tui-check-field label="staging"><input type="checkbox" name="staging" ngModel /></tui-check-field>
 *   <tui-check-field label="production"><input type="checkbox" name="production" ngModel /></tui-check-field>
 * </tui-check-group>
 * ```
 */
@Component({
  selector: "tui-check-group",
  template: `
    <fieldset class="flex flex-col">
      @if (label()) {
        <legend class="text-sm font-medium mb-1">{{ label() }}</legend>
      }
      <ng-content></ng-content>
    </fieldset>
    @if (hint()) {
      <p class="text-xs flex items-center h-5 text-neutral">{{ hint() }}</p>
    }
  `,
  host: {
    "class": "block [&_tui-check-field:not(.invalid)>tui-field-info]:hidden"
  }
})
export class CheckGroupComponent {
  label = input("");
  hint = input("");
}
