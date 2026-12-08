import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Page, PagedQuery } from '@telperion/ng-pack/pagination';

/**
 * Where a pager stands, for its summary
 */
export interface PagerSummary {
  /** The page shown, from 1 */
  readonly page: number;

  /** The number of pages, at least 1 */
  readonly pageCount: number;

  /** The count of all matching items, on every page */
  readonly total: number;
}

/**
 * Previous and next buttons for a `PagedQuery` of `@telperion/ng-pack/pagination`, with where the list
 * stands between them (`Page 2 of 5 · 112 in all`). The buttons set the query's page; the summary and
 * their disabled states follow the page the server answered (`null` before it did).
 *
 * Styled with Tailwind v4 utilities and the theme's `neutral` colour; give the host classes for its place
 * (`class="mt-4"`). For another language, give `previousLabel`, `nextLabel`, `label` and `summary`.
 *
 * @example
 * ```html
 * <tui-pager class="mt-4" [query]="query" [page]="members()" />
 * <tui-pager [query]="query" [page]="members()" label="Sayfalar" previousLabel="Önceki" nextLabel="Sonraki"
 *   [summary]="summary" />
 * ```
 */
@Component({
  selector: 'tui-pager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" [class]="buttonClass" [disabled]="!hasPrevious()" (click)="query().page.set(query().page() - 1)">
      {{ previousLabel() }}
    </button>
    <span class="text-sm" aria-live="polite">{{ summaryText() }}</span>
    <button type="button" [class]="buttonClass" [disabled]="!hasNext()" (click)="query().page.set(query().page() + 1)">
      {{ nextLabel() }}
    </button>
  `,
  host: {
    class: 'flex items-center gap-4',
    role: 'navigation',
    '[attr.aria-label]': 'label()',
  },
})
export class PagerComponent {
  /** The summary in English: `Page 2 of 5 · 112 in all` */
  static summary({ page, pageCount, total }: PagerSummary): string {
    return `Page ${page} of ${pageCount} · ${total} in all`;
  }

  /** The query whose page the buttons set */
  readonly query = input.required<PagedQuery>();

  /** The page the server answered, `null` (or `undefined`) before it did */
  readonly page = input.required<Pick<Page<unknown>, 'total' | 'pageSize'> | null | undefined>();

  /** The accessible name of the navigation */
  readonly label = input('Pages');

  readonly previousLabel = input('Previous');

  readonly nextLabel = input('Next');

  /** Words where the list stands */
  readonly summary = input<(summary: PagerSummary) => string>(PagerComponent.summary);

  protected readonly buttonClass =
    'rounded-md px-3 py-1 text-sm font-medium transition hover:bg-neutral/10 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent';

  protected readonly pageCount = computed(() => PagedQuery.pageCount(this.page()));

  protected readonly hasPrevious = computed(() => this.query().page() > 1);

  protected readonly hasNext = computed(() => this.query().page() < this.pageCount());

  protected readonly summaryText = computed(() => this.summary()({
    page: this.query().page(),
    pageCount: this.pageCount(),
    total: this.page()?.total ?? 0,
  }));
}
