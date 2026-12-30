import { computed, DestroyRef, DOCUMENT, inject, Injectable, InjectionToken, Injector, type Provider, signal, untracked } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { type ActivatedRouteSnapshot, NavigationCancel, NavigationEnd, NavigationError, type Route, Router } from '@angular/router';
import {
  type AskAboutDrafts,
  createDrafts,
  type DraftEntry,
  type DraftEntryOptions,
  type DraftGroup,
  type DraftSource,
  type DraftStore,
} from '@telperion/app-kit/draft';
import { holdTab } from '@telperion/app-kit/draft/browser';
import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import { defer, distinctUntilChanged, EMPTY, filter, map, type Observable, of, share, startWith, take, tap, withLatestFrom } from 'rxjs';

/** Options of {@link provideDrafts} */
export interface DraftsOptions {
  /** Where forms with a `draftKey` keep their text. Left out: where the parent's do, or nowhere. */
  store?: DraftStore;

  /**
   * The group this one is a part of. Left out, it is the one around it: that of the component above, of the app.
   * A micro frontend gives the `group` of its shell; `null` makes a group of its own, which leaving the page around it
   * does not ask about.
   */
  parent?: DraftGroup | null;

  /**
   * How long leaving waits for a save that is going on, in milliseconds
   *
   * @default 2000
   */
  patience?: number;

  /**
   * Asks whether what is unsaved may be lost, when no component with a `draftQuestion()` is there to do it
   *
   * @default the parent's question, or the browser's `confirm`
   */
  ask?: AskAboutDrafts;
}

/** Something that is no plain form and knows by itself whether it is saved, in signals */
export interface DraftSignals extends DraftEntryOptions {
  /** Whether it holds what is not saved */
  unsaved: () => boolean;
  /** Whether it is being saved */
  pending?: () => boolean;
}

const OPTIONS = new InjectionToken<DraftsOptions>('DraftsOptions');

/**
 * What people typed on this page and did not save. A `<form tngDraft>` adds itself; a route with {@link guard} is left
 * only once {@link leave} agrees, and closing the browser's tab makes the browser ask.
 *
 * It works without being provided. {@link provideDrafts} gives it a store and other options, or makes a group of its
 * own for a part of the page.
 */
@Injectable({ providedIn: 'root' })
export class Drafts {
  /**
   * The `info` of a navigation that drops what is unsaved without asking, because what it is about is gone: the item
   * was deleted, the person left the team. A navigation after a successful save does not need it.
   *
   * ```ts
   * router.navigate(['..'], { info: Drafts.DROP });
   * ```
   */
  static readonly DROP = '@telperion/ng-pack/draft/drop';

  /**
   * Lets a route be left only once what is typed on it is saved or may be lost. Spread it into the route:
   *
   * ```ts
   * { path: 'settings', ...Drafts.guard(), component: SettingsPage }
   * { path: 'views/:viewId', ...Drafts.guard('item'), component: ViewPage } // also when `?item=` changes
   * ```
   *
   * It sets `canDeactivate` and `runGuardsAndResolvers`: guards and resolvers of the route run again when its path or
   * one of the given query params changes, and not for other query params.
   *
   * @param queryParams The query params that decide what the page shows
   */
  static guard(...queryParams: readonly string[]): Required<Pick<Route, 'canDeactivate' | 'runGuardsAndResolvers'>> {
    const place = (route: ActivatedRouteSnapshot) => JSON.stringify([
      route.pathFromRoot.map(({ url }) => url.join('/')),
      queryParams.map(name => route.queryParamMap.getAll(name)),
    ]);

    return {
      canDeactivate: [() => inject(Drafts).#leaveRoute(inject(Router))],
      runGuardsAndResolvers: (from, to) => place(from) !== place(to),
    };
  }

  private static sourceOf({ unsaved, pending = () => false }: DraftSignals, injector: Injector): DraftSource {
    const state = computed(() => ({ unsaved: unsaved(), pending: pending(), kept: false as const }));
    const changes$ = toObservable(state, { injector });

    // An effect is late: each subscription starts with what the signals say at that moment
    return { state$: defer(() => changes$.pipe(startWith(null), map(() => untracked(state)), distinctUntilChanged())) };
  }

  readonly #options = inject(OPTIONS, { optional: true }) ?? {};
  readonly #above = inject(Drafts, { skipSelf: true, optional: true });
  readonly #parent = this.#options.parent === undefined ? this.#above?.group : this.#options.parent;
  readonly #document = inject(DOCUMENT);
  readonly #askers = signal<readonly AskAboutDrafts[]>([]);
  /** What the navigation that is going on leaves behind */
  readonly #dropped = signal<ReadonlySet<DraftSource>>(new Set());

  /** The group itself, for what is not Angular's: a `draft()` of your own, the `parent` of a micro frontend */
  readonly group: DraftGroup = createDrafts({
    ask: labels => this.#ask(labels),
    parent: this.#parent,
    patience: this.#options.patience,
  });

  /** Where forms with a `draftKey` keep their text */
  readonly store: DraftStore | null = this.#options.store ?? this.#above?.store ?? null;

  /** One question for everybody who asks at the same time, e.g. the guards of a page and of the page around it */
  readonly #leave$ = this.group.leave().pipe(share());

  constructor() {
    const holding = (this.#parent ? EMPTY : holdTab(this.group)).subscribe();

    inject(DestroyRef).onDestroy(() => {
      holding.unsubscribe();
      this.group.dispose();
    });
  }

  /**
   * Whether what is typed here may be left: saves what saves by itself, waits for it, and asks about the rest. The
   * guard does it for a route; call it before a panel closes that is no route.
   */
  leave(): Observable<boolean> {
    return this.#leave$;
  }

  /**
   * Adds what is no plain form, such as a field that saves by itself, until the injection context is destroyed.
   *
   * ```ts
   * inject(Drafts).add({ label: 'Title', unsaved: this.changed, pending: this.save.pending, flush: () => this.commit() });
   * ```
   */
  add(draft: DraftSignals, injector: Injector = inject(Injector)): void {
    this.include(Drafts.sourceOf(draft, injector), draft, injector.get(DestroyRef));
  }

  /** Adds a draft until `destroyRef` is destroyed; `[tngDraft]` does it for its form. */
  include(source: DraftSource, options: DraftEntryOptions, destroyRef: DestroyRef = inject(DestroyRef)): void {
    destroyRef.onDestroy(this.group.add(source, options));
  }

  /** Whether the navigation that is going on drops this draft, so that nothing of it is to be kept */
  drops(source: DraftSource): boolean {
    return untracked(this.#dropped).has(source) || !!this.#above?.drops(source);
  }

  /** Lets `ask` ask from now on, before anybody else; `draftQuestion()` does it for its component. */
  askWith(ask: AskAboutDrafts): () => void {
    this.#askers.update(askers => [...askers, ask]);

    return () => this.#askers.update(askers => askers.filter(other => other !== ask));
  }

  #ask(labels: readonly string[]): MaybeAsync<boolean> {
    const ask = untracked(this.#askers).at(-1) ?? this.#options.ask ?? this.#parent?.ask ?? (what => this.#confirm(what));

    return ask(labels);
  }

  #confirm(labels: readonly string[]): boolean {
    return this.#document.defaultView?.confirm(`Not saved yet: ${labels.join(', ')}. Leave without saving?`) ?? true;
  }

  #leaveRoute(router: Router): Observable<boolean> {
    const drops = router.currentNavigation()?.extras.info === Drafts.DROP;

    return (drops ? of(true) : this.leave()).pipe(tap(leaves => leaves && this.#drop(router, drops)));
  }

  /**
   * Agreeing is not leaving: another guard or a resolver can still stop the navigation, and then the text has to be
   * here. So it is dropped by what is destroyed on the way (`drops()`), and at the end by what stayed on the page.
   */
  #drop(router: Router, all: boolean): void {
    const left = (entry: DraftEntry) => all || (entry.unsaved && !entry.kept);

    this.group.entries$.pipe(take(1)).subscribe(entries => this.#dropped.set(new Set(entries.filter(left).map(({ source }) => source))));
    router.events.pipe(
      filter(event => event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError),
      take(1),
      withLatestFrom(this.group.entries$),
    ).subscribe(([event, remaining]) => {
      const dropped = untracked(this.#dropped);

      this.#dropped.set(new Set());
      // Nobody was asked about what a dropping navigation leaves on the page, so that stays
      remaining
        .filter(({ source }) => event instanceof NavigationEnd && !all && dropped.has(source))
        .forEach(({ source }) => source.discard?.());
    });
  }
}

/**
 * Provides {@link Drafts} with options: for the app, for a route, or in the `providers` of a component whose part of
 * the page can be left on its own.
 *
 * ```ts
 * bootstrapApplication(App, { providers: [provideDrafts({ store: keyValueDrafts(() => sessionStorage) })] });
 * ```
 */
export function provideDrafts(options: DraftsOptions = {}): Provider[] {
  return [{ provide: OPTIONS, useValue: options }, Drafts];
}
