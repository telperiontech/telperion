import { computed, type Injector, linkedSignal, type Signal, type WritableSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { compact } from '@telperion/js-utils/object/compact';
import { jsonEqual } from '@telperion/js-utils/object/json-equal';
import { debounceTime, distinctUntilChanged, map, Subject } from 'rxjs';

import type { Page, PageQuery } from './page';

/**
 * Options of a {@link PagedQuery}
 *
 * @template F The filters of the list: the values of the form other than `search`
 */
export interface PagedQueryOptions<F extends object = object> {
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
   * Turns the form's values other than `search` into the filters of the request, when the form's names or
   * values are not the query parameters' (a date as an ISO day, a list joined with commas). Of what it
   * returns, `null`, `undefined`, `''` and `false` are left out and every other value is sent as `String(value)`.
   *
   * @default The values as they are
   */
  filters?: (values: Partial<F>) => Readonly<Record<string, unknown>>;

  /**
   * Needed outside an injection context
   */
  injector?: Injector;
}

/**
 * A value of a search form: what `(tngValueChange)` (or `NgForm`'s `valueChanges`) gives for a form
 * with a control named `search`. The form's other controls are the filters of a {@link PagedQuery}.
 */
export interface PageSearch {
  readonly search?: string | null;
}

/**
 * #### Paged Query
 *
 * The query of a paged list, for a list endpoint that takes `PageQuery` of `@telperion/nest-pack/pagination`
 * (`?page&pageSize&search`): the search a form types (trimmed and debounced), the filters the form's other
 * controls choose, and the page, which starts over at 1 with every new search and every changed filter.
 * Feed `searches` from the form and the page from a pager (`tui-pager` of `@telperion/ng-ui/pager`), and
 * give `queryParams` to `fetcherSignal`.
 *
 * Filters are the values of the form other than `search` (a status select, a checkbox), for an endpoint
 * whose query class extends `PageQuery` with them. They are not debounced: a select or a checkbox changes
 * the list at once, only the typed search waits. An empty filter (`null`, `undefined`, `''`, `false`) is
 * left out of the request; every other value is sent as `String(value)` (`true` as `'true'`). The
 * `filters` option maps values that need another name or form. A filter can not be named `page`,
 * `pageSize` or `search`: those stay the query's own.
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
 *
 * @example
 * ```ts
 * // <form role="search" (tngValueChange)="query.searches.next($event)">
 * //   <input type="search" name="search" ngModel>
 * //   <select name="status" [ngModel]="null">…</select>
 * //   <input type="checkbox" name="archived" [ngModel]="false">
 * // </form>
 * protected readonly query = new PagedQuery<{ status: 'active' | 'invited' | null; archived: boolean }>();
 * // ?page=1&pageSize=25&search=ada&status=active&archived=true
 * ```
 *
 * @template F The filters of the list: the values of the form other than `search`
 */
export class PagedQuery<F extends object = object> {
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

  /**
   * A record as query parameters: `null`, `undefined`, `''` and `false` are left out, every other value is a string
   */
  static #params(values: object): Record<string, string> {
    return Object.fromEntries(Object.entries(compact(values, ['', false])).map(([key, value]) => [key, String(value)]));
  }

  /** The values of the form, its search and its filters: `(tngValueChange)="query.searches.next($event)"` */
  readonly searches = new Subject<PageSearch & Partial<F>>();

  /** The items per page */
  readonly pageSize: number;

  /** The search, trimmed, once typing pauses; `''` for none */
  readonly search: Signal<string>;

  /** The filters as query parameters, as soon as one changes; the empty ones are left out */
  readonly filters: Signal<Readonly<Record<string, string>>>;

  /** The page to show, from 1; a new search or a changed filter starts over at the first. A pager sets it. */
  readonly page: WritableSignal<number>;

  /** The query of the request without its filters: the page, the page size and the search, left out when empty */
  readonly query: Signal<PageQuery>;

  /** {@link query} and {@link filters} as query parameters, e.g. `fetcherSignal`'s `queryParams` */
  readonly queryParams: Signal<Record<string, string>>;

  /**
   * @param options The page size, the search's debounce, the filters' mapping and the injector
   */
  constructor({ pageSize = PagedQuery.DEFAULT_PAGE_SIZE, debounce = PagedQuery.DEFAULT_DEBOUNCE, filters = values => values, injector }: PagedQueryOptions<F> = {}) {
    this.pageSize = pageSize;
    this.search = toSignal(this.searches.pipe(
      map(({ search }) => (search ?? '').trim()),
      debounceTime(debounce),
      distinctUntilChanged(),
    ), { initialValue: '', injector });
    this.filters = toSignal(this.searches.pipe(
      map(({ search: _search, ...values }) => PagedQuery.#params(filters(values as Partial<F>))),
      distinctUntilChanged<Record<string, string>>(jsonEqual),
    ), { initialValue: {}, injector });
    this.page = linkedSignal({ source: () => ({ search: this.search(), filters: this.filters() }), computation: () => 1 });
    this.query = computed(() => ({ page: this.page(), pageSize, ...compact({ search: this.search() }, ['']) }));
    this.queryParams = computed(() => ({ ...this.filters(), ...PagedQuery.#params(this.query()) }));
  }
}
