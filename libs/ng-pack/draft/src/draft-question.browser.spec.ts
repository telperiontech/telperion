import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { DialogDirective } from '@telperion/ng-pack/dialog';

import { DraftDirective } from './draft.directive';
import { draftQuestion } from './draft-question';
import { Drafts } from './drafts';

@Component({
  imports: [DialogDirective, DraftDirective, FormsModule],
  template: `
    <form tngDraft="Note"><textarea name="text" ngModel></textarea></form>
    <dialog [tngDialog]="question">
      @if (question.shown(); as labels) {
        <p>{{ labels.join(', ') }}</p>
        <button (click)="question.leave()">Discard</button>
        <button (click)="question.close()">Keep editing</button>
      }
    </dialog>
  `,
})
class Page {
  readonly question = draftQuestion();
  readonly drafts = inject(Drafts);
}

describe('draftQuestion() with a native dialog', () => {
  async function ask() {
    const fixture = TestBed.createComponent(Page);
    const page: HTMLElement = fixture.nativeElement;
    const answers: boolean[] = [];

    document.body.append(page);
    await fixture.whenStable();

    const text = page.querySelector('textarea')!;

    text.value = 'Hello';
    text.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.componentInstance.drafts.leave().subscribe(leaves => answers.push(leaves));

    const dialog = page.querySelector('dialog')!;

    await vi.waitUntil(() => dialog.open);

    return { fixture, page, dialog, answers };
  }

  it('leaves with its button, and closes', async () => {
    const { page, dialog, answers } = await ask();

    expect(page.querySelector('dialog p')?.textContent).toBe('Note');
    page.querySelector('button')!.click();
    await vi.waitUntil(() => !dialog.open);
    expect(answers).toEqual([true]);
  });

  it('keeps editing when the browser closes it, as Escape does', async () => {
    const { fixture, dialog, answers } = await ask();

    dialog.close();
    await vi.waitUntil(() => answers.length);
    expect(answers).toEqual([false]);
    await fixture.whenStable();
    expect(fixture.componentInstance.question()).toBeNull();
  });
});
