import { DestroyRef, inject } from '@angular/core';
import { type DialogSignal, dialogSignal } from '@telperion/ng-pack/dialog';
import { defer, finalize, type Observable, Subject, take } from 'rxjs';

import { Drafts } from './drafts';

/**
 * The question whether what is unsaved may be lost: a `dialogSignal` whose target are the labels of what is unsaved.
 *
 * - `leave()` answers "leave without saving"
 * - `close()`, also with `Esc`, answers "keep editing"
 *
 * Both are safe to pass around, they do not use `this`.
 */
export type DraftQuestion = DialogSignal<readonly string[]> & {
  leave(): void;
};

/**
 * Lets a component ask before typed text is lost, in place of the browser's `confirm`: put it once in the app's shell.
 * It asks while the component is there. The question closes by itself when everything got saved in the meantime.
 *
 * ```ts
 * readonly question = draftQuestion();
 * ```
 * ```html
 * <dialog [tngDialog]="question">
 *   @if (question.shown(); as labels) {
 *     <p>Not saved yet: {{ labels.join(', ') }}</p>
 *     <button (click)="question.leave()">Discard</button>
 *     <button (click)="question.close()">Keep editing</button>
 *   }
 * </dialog>
 * ```
 *
 * Call it in an injection context.
 */
export function draftQuestion(): DraftQuestion {
  const dialog = dialogSignal<readonly string[]>();
  const { close } = dialog;
  const answers = new Subject<boolean>();
  const ask = (labels: readonly string[]): Observable<boolean> => defer(() => {
    dialog.open(labels);

    return answers.pipe(take(1), finalize(close));
  });
  const stopAsking = inject(Drafts).askWith(ask);

  inject(DestroyRef).onDestroy(() => {
    stopAsking();
    // Nobody can answer anymore: what is typed stays
    answers.next(false);
  });

  return Object.assign(dialog, {
    leave: () => answers.next(true),
    close: () => answers.next(false),
  });
}
