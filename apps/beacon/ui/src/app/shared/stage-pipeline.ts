import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Cell, Stage, VersionCells } from '../core/api';

/**
 * A version's chain as a row of stages, each coloured by its state and linked to its source.
 * `md` is chips with arrows between them; `sm` is one joined strip, for the compact package cards.
 */
@Component({
  selector: 'bcn-stage-pipeline',
  template: `
    <ol class="flex items-center" [class]="size() === 'sm' ? 'text-[11px] leading-4' : 'flex-wrap gap-1 text-xs'">
      @for (s of stages(); track s.stage; let last = $last) {
        <li class="min-w-0">
          @if (s.cell.url) {
            <a [href]="s.cell.url" target="_blank" rel="noopener" [class]="s.classes" [title]="s.title">{{ s.stage }}</a>
          } @else {
            <span [class]="s.classes" [title]="s.title">{{ s.stage }}</span>
          }
        </li>
        @if (!last && size() === 'md') {
          <li aria-hidden="true" class="text-neutral-400">→</li>
        }
      }
    </ol>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StagePipeline {
  private static readonly STATE_CLASSES: Record<Cell['state'], string> = {
    ok: 'bg-success/15 text-success border-success/40',
    pending: 'bg-warning/15 text-warning border-warning/40 animate-pulse',
    failed: 'bg-danger/15 text-danger border-danger/40',
    missing: 'bg-transparent text-neutral-400 border-neutral-300 border-dashed dark:border-neutral-700',
  };

  private static readonly SIZE_CLASSES = {
    md: () => 'inline-block rounded px-2 py-0.5',
    sm: (first: boolean, last: boolean) =>
      ['block truncate px-1.5', first ? 'rounded-l' : '-ml-px', last ? 'rounded-r' : ''].join(' '),
  };

  readonly chain = input.required<Stage[]>();
  readonly version = input<VersionCells | null>(null);
  readonly size = input<'sm' | 'md'>('md');

  protected readonly stages = computed(() =>
    this.chain().map((stage, i, all) => {
      const cell = this.version()?.cells[stage] ?? { state: 'missing' as const };
      const shape = StagePipeline.SIZE_CLASSES[this.size()](i === 0, i === all.length - 1);

      return {
        stage,
        cell,
        classes: `border ${shape} ${StagePipeline.STATE_CLASSES[cell.state]}`,
        title: [stage, cell.state, cell.detail].filter(Boolean).join(': '),
      };
    }),
  );
}
