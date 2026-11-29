import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import '@telperion/elements/button';
import '@telperion/elements/icon';
import '@telperion/elements/popover';

import { Gap, Links, PackageView } from '../core/api';
import { Clock } from '../core/clock';
import { AgePipe } from '../shared/age.pipe';
import { StagePipeline } from '../shared/stage-pipeline';

/** A link of the card's header, drawn as an icon. */
interface CardLink {
  href: string;
  label: string;
  family: 'brand' | 'material';
  icon: string;
}

/**
 * One package on the overview, compact: name, newest version and links; the chain as a strip;
 * one status line (the most urgent gap, the others in a popover; a running plan; unreleased
 * commits). The left edge is coloured by the most urgent state.
 */
@Component({
  selector: 'bcn-package-card',
  imports: [RouterLink, StagePipeline, AgePipe],
  templateUrl: './package-card.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PackageCard {
  private static readonly REGISTRY_ICONS: Record<NonNullable<Links['registryKind']>, Pick<CardLink, 'family' | 'icon'>> = {
    npm: { family: 'brand', icon: 'npm' },
    dockerhub: { family: 'brand', icon: 'docker' },
    ghcr: { family: 'material', icon: 'deployed_code' },
  };

  readonly pkg = input.required<PackageView>();
  protected readonly now = inject(Clock).now;

  /** Stuck gaps first, then the oldest. */
  protected readonly gaps = computed(() =>
    [...this.pkg().gaps].sort((a, b) => Number(b.stuck) - Number(a.stuck) || a.since.localeCompare(b.since)),
  );

  protected readonly tone = computed(() => {
    const p = this.pkg();

    if (p.gaps.some(g => g.stuck || g.state === 'failed')) return 'danger';

    if (p.gaps.length > 0 || p.activeRun) return 'warning';

    return 'none';
  });

  protected readonly links = computed(() => PackageCard.links(this.pkg().links));

  protected gapText(g: Gap): string {
    return `${g.version} ${g.state === 'failed' ? g.to + ' failed' : 'not ' + g.to}`;
  }

  private static links({ repo, ci, registry, registryKind }: Links): CardLink[] {
    return [
      repo && { href: repo, label: 'Repository', family: 'brand' as const, icon: 'github' },
      ci && { href: ci, label: 'CI workflow', family: 'brand' as const, icon: 'githubactions' },
      registry && {
        href: registry,
        label: 'Registry',
        ...(registryKind ? PackageCard.REGISTRY_ICONS[registryKind] : { family: 'material' as const, icon: 'package_2' }),
      },
    ].filter((l): l is CardLink => !!l);
  }
}
