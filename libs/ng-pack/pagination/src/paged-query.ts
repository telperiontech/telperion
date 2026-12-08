import { computed, type Injector, linkedSignal, type Signal, type WritableSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { compact } from '@telperion/js-utils/object/compact';
import { debounceTime, distinctUntilChanged, map, Subject } from 'rxjs';

import type { Page, PageQuery } from './page';

/**
 * Options of a {@link PagedQuery}
 */
export interface PagedQueryOptions {
  /**
   * The items per page
   *
   * @default 25 (`PageQuery`'s default in nest-pack)
   */
  pageSize?: number;

  /**
   * Milliseconds the search waits for typing to pause before it changes
   *
   * @default 300
   */
  debounce?: number;

  /**
   * Needed outside an injection context
   */
  injector?: Injector;
}

/**
 * A value of a search form: what `(tngValueChange)` (or `NgForm`'s `valueChanges`) gives for a form
 * with a control named `search`
 */
export interface PageSearch {
  readonly search?: string | null;
}

/**
 * #### Paged Query
 *
 * The query of a paged list, for a list endpoint that takes `PageQuery` of `@telperion/nest-pack/pagination`
 * (`?page&pageSize&search`): the search a form types (trimmed and debounced), and the page, which starts
 * over at 1 with every new search. Feed `searches` from the search form and the page from a pager
 * (`tui-pager` of `@telperion/ng-ui/pager`), and give `queryParams` to `fetcherSignal`.
 *
 * Create it in an injection context (a field initializer), or give an `injector`.
 *
 * @example
 * ```ts
 * @Component({
 *   imports: [FieldModule, PagerComponent],
 *   template: `
 *     <form role="search" (tngValueChange)="query.searches.next($event)">
 *       <tui-field label="Search"><input type="search" name="search" ngModel></tui-field>
 *     </form>
 *     @for (member of members()?.items ?? []; track member.id) { … }
 *     <tui-pager [query]="query" [page]="members()" />
 *   `,
 * })
 * export class MembersPage {
 *   protected readonly query = new PagedQuery();
 *
 *   protected readonly members = fetcherSignal<Page<Member> | null>({
 *     url: '/api/members',
 *     queryParams: this.query.queryParams,
 *     fallback: null,
 *   });
 * }
 * ```
 */
export class PagedQuery {
  /** The items per page when no `pageSize` is given: `PageQuery`'s default in nest-pack */
  static readonly DEFAULT_PAGE_SIZE = 25;

  /** Milliseconds the search waits for typing to pause when no `debounce` is given */
  static readonly DEFAULT_DEBOUNCE = 300;

  /**
   * The number of pages of a list: 1 for an empty list, and while there is no page yet
   *
   * @param page The page the server answered, or `null` / `undefined` before it did
   */
  static pageCount(page: Pick<Page<unknown>, 'total' | 'pageSize'> | null | undefined): number {
    return Math.max(1, Math.ceil((page?.total ?? 0) / (page?.pageSize ?? 1)));
  }

  /** The values of the search form: `(tngValueChange)="query.searches.next($event)"` */
  readonly searches = new Subject<PageSearch>();

  /** The items per page */
  readonly pageSize: number;

  /** The search, trimmed, once typing pauses; `''` for none */
  readonly search: Signal<string>;

  /** The page to show, from 1; a new search starts over at the first. A pager sets it. */
  readonly page: WritableSignal<number>;

  /** The query of the request: the page, the page size and the search, left out when empty */
  readonly query: Signal<PageQuery>;

  /** {@link query} as query parameters, e.g. `fetcherSignal`'s `queryParams` */
  readonly queryParams: Signal<Record<string, string>>;

  /**
   * @param options The page size, the search's debounce and the injector
   */
  constructor({ pageSize = PagedQuery.DEFAULT_PAGE_SIZE, debounce = PagedQuery.DEFAULT_DEBOUNCE, injector }: PagedQueryOptions = {}) {
    this.pageSize = pageSize;
    this.search = toSignal(this.searches.pipe(
      map(({ search }) => (search ?? '').trim()),
      debounceTime(debounce),
      distinctUntilChanged(),
    ), { initialValue: '', injector });
    this.page = linkedSignal({ source: this.search, computation: () => 1 });
    this.query = computed(() => ({ page: this.page(), pageSize, ...compact({ search: this.search() }, ['']) }));
    this.queryParams = computed(() => Object.fromEntries(
      Object.entries(this.query()).map(([key, value]) => [key, String(value)]),
    ));
  }
}
