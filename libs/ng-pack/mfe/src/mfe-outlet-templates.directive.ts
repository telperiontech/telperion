import { Directive } from '@angular/core';

/** What a {@link MfeErrorDirective} template gets */
export interface MfeErrorContext {
  /** What loading or starting the remote failed with (`let-error`) */
  readonly $implicit: unknown;
  /**
   * Loads and starts the remote again (`let-retry="retry"`). It may fail again: some loaders remember a file that
   * failed to download until the page reloads
   */
  readonly retry: () => void;
}

/**
 * What `<tng-mfe-outlet>` shows while its remote loads and starts:
 *
 * ```html
 * <ng-template tngMfeLoading><p role="status">Loading…</p></ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[tngMfeLoading]' })
export class MfeLoadingDirective {}

/**
 * What `<tng-mfe-outlet>` shows when its remote failed to load or start:
 *
 * ```html
 * <ng-template tngMfeError let-error let-retry="retry">
 *   <p role="alert">Could not open the calendar.</p>
 *   <button type="button" (click)="retry()">Try again</button>
 * </ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[tngMfeError]' })
export class MfeErrorDirective {
  /** Types the template's variables */
  static ngTemplateContextGuard(_directive: MfeErrorDirective, _context: unknown): _context is MfeErrorContext {
    return true;
  }
}
