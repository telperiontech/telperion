import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import '@telperion/elements/button';
import '@telperion/elements/icon';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { Subject, map, merge, withLatestFrom } from 'rxjs';

import { ActionPreview } from '../actions/action-preview';
import { ActionRequest, PackageDetail, VersionCells } from '../core/api';
import { Clock } from '../core/clock';
import { Live } from '../core/live';
import { AgePipe } from '../shared/age.pipe';
import { LoadFailure } from '../shared/load-failure';
import { StagePipeline } from '../shared/stage-pipeline';
import { StateBadge } from '../shared/state-badge';

/** The release form's value: the bump, whether to review the notes first and a deploy tick per target. */
interface ReleaseForm {
  bump: string;
  notes: boolean;
  deploy?: Record<string, boolean>;
}

/**
 * One package: every version with its chain (newest first), the actions its adapters support
 * (release, deploy, re-run), its plan runs and the recent events. Live.
 */
@Component({
  selector: 'bcn-package-page',
  host: { class: 'mx-auto block max-w-5xl' },
  imports: [RouterLink, DatePipe, FieldModule, StagePipeline, AgePipe, StateBadge, ActionPreview, LoadFailure],
  templateUrl: './package-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PackagePage {
  /** Targets a version can be deployed to: it is published (or has no artifact stage) and not running there. */
  private static deployTargets(d: PackageDetail, v: VersionCells): string[] {
    const published = !d.chain.includes('published') || v.cells.published?.state === 'ok';
    const running = new Set(v.cells.deployed?.targets?.filter(t => t.state === 'ok').map(t => t.target));
    return published ? d.actions.deploy.filter(t => !running.has(t)) : [];
  }

  /** The release action a release form value asks for. */
  private static releaseRequest(form: ReleaseForm, pkg: string): ActionRequest {
    return { kind: 'release', package: pkg, bump: form.bump, notes: form.notes, deploy: form.deploy };
  }

  /** The route's :name. */
  readonly name = input.required<string>();

  protected readonly now = inject(Clock).now;

  protected readonly detail = fetcherSignal<PackageDetail | null, null, { name: string }>({
    url: '/api/packages/:name',
    params: computed(() => ({ name: this.name() })),
    fallback: null,
    keep: 'same-request',
    reloadOn: inject(Live).changesOf(() => this.name()),
  });

  protected readonly gapVersions = computed(() => new Set(this.detail()?.gaps.map(g => g.version)));

  /** Per version, the targets it can be deployed to. */
  protected readonly deployable = computed(() => {
    const d = this.detail();
    return new Map(d?.versions.map(v => [v.version, PackagePage.deployTargets(d, v)]) ?? []);
  });

  /** The release form's value on each valid submit. */
  protected readonly releases = new Subject<ReleaseForm>();

  /** Actions asked for (a deploy or re-run button); null closes the preview. */
  protected readonly requests = new Subject<ActionRequest | null>();

  /** The action being previewed (a release form or a button); closed when another package opens. */
  protected readonly request = toSignal(
    merge(
      this.requests,
      this.releases.pipe(withLatestFrom(toObservable(this.name)), map(([form, pkg]) => PackagePage.releaseRequest(form, pkg))),
      toObservable(this.name).pipe(map(() => null)),
    ),
    { initialValue: null },
  );
}
