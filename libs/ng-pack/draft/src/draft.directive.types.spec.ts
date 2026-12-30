// @vitest-environment node
import { formatDiagnostics, performCompilation, readConfiguration } from '@angular/compiler-cli';
import { resolve } from 'node:path';
import ts from 'typescript';

/** The type errors of a page's template under `strictTemplates`, which the other specs do not check */
function templateErrors(forms: string): string {
  const lib = resolve(import.meta.dirname, '../..');
  const page = resolve(import.meta.dirname, 'page.ts');
  const source = `
    import { Component } from '@angular/core';
    import { FormsModule } from '@angular/forms';
    import { action } from '@telperion/app-kit/action';
    import { actionSignal } from '@telperion/ng-pack/action-signal';
    import { DialogDirective } from '@telperion/ng-pack/dialog';
    import { ValidSubmitDirective } from '@telperion/ng-pack/forms';
    import { DraftDirective, draftQuestion, Drafts } from './index';

    export const route = { path: 'profile', ...Drafts.guard('item'), canActivate: [] } satisfies import('@angular/router').Route;

    @Component({
      selector: 'app-page',
      imports: [DialogDirective, DraftDirective, FormsModule, ValidSubmitDirective],
      template: \`${forms}\`,
    })
    export class Page {
      readonly save = actionSignal({ request: async (profile: { readonly name: string }) => profile.name.length });
      readonly add = action(async (name: string) => name);
      readonly question = draftQuestion();
      readonly name = 'Ada';
    }
  `;
  const { options } = readConfiguration(resolve(lib, 'tsconfig.lib.json'), { noEmit: true });
  const host = ts.createIncrementalCompilerHost(options);
  const { fileExists, getSourceFile, readFile } = host;

  Object.assign(host, {
    fileExists: (path: string) => resolve(path) === page || fileExists(path),
    readFile: (path: string) => (resolve(path) === page ? source : readFile(path)),
    getSourceFile: (path: string, ...rest: [ts.ScriptTarget]) => (resolve(path) === page
      ? ts.createSourceFile(path, source, ...rest)
      : getSourceFile(path, ...rest)),
  });

  return formatDiagnostics(performCompilation({ rootNames: [page], options, host }).diagnostics);
}

describe('[tngDraft] under strictTemplates', () => {
  it('takes any action, and gives its state to the template', () => {
    expect(templateErrors(`
      <form tngDraft="Profile" [savedBy]="save" [draftKey]="'profile-' + name" #draft="tngDraft" (tngValidSubmit)="save.run($event)">
        @if (draft.restored()) { <button type="button" (click)="draft.discard()">{{ draft.conflicts().join() }}</button> }
      </form>
      <form tngDraft="New" [savedBy]="add"></form>
      <dialog [tngDialog]="question">
        @if (question.shown(); as labels) { <button (click)="question.leave()">{{ labels.join(', ') }}</button> }
      </dialog>
    `)).toBe('');
  }, 60_000);

  it('takes nothing else', () => {
    expect(templateErrors('<form tngDraft="Profile" [savedBy]="name"></form>')).toContain('is not assignable');
  }, 60_000);
});
