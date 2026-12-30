import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, computed, input, output } from '@angular/core';
import '@telperion/elements/button';
import '@telperion/elements/icon';
import { actionSignal, foldActions, onChange, onFailure } from '@telperion/ng-pack/action-signal';
import { Drafts } from '@telperion/ng-pack/draft';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { navigateOn } from '@telperion/ng-pack/router';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { map } from 'rxjs';

import { ActionRequest, Preview } from '../core/api';
import { failureOf } from '../core/failure-of';
import { PlanGraph } from '../shared/plan-graph';
import { RequirementChips } from './requirement-chips';

/** What the user confirms: the preview they saw, the tick for a major version, and the release notes by step key. */
interface Confirmation {
  fingerprint: string;
  major: boolean;
  notes: Record<string, string>;
}

/**
 * The preview of an action, recipe or ad-hoc plan, and its confirmation. Nothing is written until the user starts it;
 * the server checks that the preview still holds and answers with the new one if it moved.
 * On start it opens the run.
 */
@Component({
  selector: 'bcn-action-preview',
  imports: [FieldModule, PlanGraph, RequirementChips],
  templateUrl: './action-preview.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActionPreview {
  /** The preview a refusal brings along, when the state moved or a check failed. */
  private static newer(err: unknown): Preview | null {
    return err instanceof HttpErrorResponse ? (err.error?.preview ?? null) : null;
  }

  /** The major version changes, named for the confirmation: " (lib 1.4.0 → 2.0.0)". */
  private static majors(p: Preview): string {
    const list = p.steps.filter(s => s.major).map(s => `${s.package} ${s.from ?? ''} → ${s.version}`);
    return list.length ? ` (${list.join(', ')})` : '';
  }

  protected readonly majors = ActionPreview.majors;

  /** The action, recipe or plan to preview. */
  readonly request = input.required<ActionRequest>();
  /** The user closed the preview without starting. */
  readonly closed = output<void>();

  protected readonly fetched = fetcherSignal<Preview | null, ActionRequest>({
    url: '/api/actions/preview',
    method: 'post',
    body: this.request,
    fallback: null,
    keep: 'same-request', // the preview of another action never shows for this one
  });

  protected readonly start = actionSignal({
    request: (confirm: Confirmation, { http }) => http.post<{ run: number }>('/api/actions', { ...this.request(), confirm }),
  });
  /** What was typed to get here is in the run now, so nothing asks about it. */
  protected readonly leaving = navigateOn(this.start.succeeded.pipe(map(({ run }) => ({ to: ['/runs', run], info: Drafts.DROP }))));

  /** Why the last start was refused or failed. */
  protected readonly failure = failureOf(this.start, onChange(this.request, () => null));

  /** The server's newer preview after a refused start. */
  readonly #newer = foldActions<Preview | null>(null, [
    onFailure(this.start, (held, err) => ActionPreview.newer(err) ?? held),
    onChange(this.request, () => null),
  ]);

  protected readonly preview = computed(() => this.#newer() ?? this.fetched());
}
