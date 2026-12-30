import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import type { Observable } from 'rxjs';

import type { Draft, DraftState } from './draft.types';

/** What a group needs of a draft. A `draft()` is one, and so is anything else that knows whether it is saved. */
export interface DraftSource {
  readonly state$: Observable<Pick<DraftState<unknown>, 'unsaved' | 'pending' | 'kept'>>;
  readonly keep?: Draft<unknown>['keep'];
  readonly discard?: Draft<unknown>['discard'];
}

/** What a group is told about a draft */
export interface DraftEntryOptions {
  /** What it is, for the question: `Title`, `New reference`. A function is asked when the question comes up. */
  label: string | (() => string);
  /** Saves the draft when it needs no button for that, e.g. the `run` of a field that saves by itself */
  flush?: () => void;
}

/** A draft of a group, as it is now */
export interface DraftEntry {
  readonly source: DraftSource;
  readonly label: string;
  readonly unsaved: boolean;
  readonly pending: boolean;
  readonly kept: DraftState<unknown>['kept'];
  /** Writes it to its store, and saves it when it saves by itself */
  flush(): void;
}

/** Asks whether what is unsaved may be lost, given what it is: `true` to leave, `false` to go on typing */
export type AskAboutDrafts = (labels: readonly string[]) => MaybeAsync<boolean>;

/** Options of `createDrafts` */
export type DraftGroupOptions = {
  /**
   * How long leaving waits for a save that is going on, in milliseconds. Then the question opens, and the save goes on.
   *
   * @default 2000
   */
  patience?: number;
} & (
  | {
    /**
     * Asks the person. An Observable is unsubscribed when everything got saved in the meantime, so that the question
     * can close by itself.
     */
    ask: AskAboutDrafts;
    /** The group this one is a part of: what is unsaved here is unsaved there too */
    parent?: DraftGroup | null;
  }
  | {
    /** Left out, the parent asks */
    ask?: AskAboutDrafts;
    parent: DraftGroup;
  }
);

/** The drafts of one place that can be left as a whole: an app, a page, a panel */
export interface DraftGroup {
  /** The drafts of this group and the groups below it: now, and after every change */
  readonly entries$: Observable<readonly DraftEntry[]>;

  /**
   * Adds a draft
   *
   * @returns Removes it again
   */
  add(source: DraftSource, options: DraftEntryOptions): () => void;

  /**
   * Makes another group a part of this one. `createDrafts({ parent })` does it.
   *
   * @returns Takes it out again
   */
  join(child: Pick<DraftGroup, 'entries$'>): () => void;

  /** Writes every draft to its store and saves those that save by themselves, now */
  flush(): void;

  /**
   * Whether this place may be left: flushes, waits for what is being saved, and asks about what would still be lost.
   * Each subscription asks again; unsubscribing takes the question back.
   */
  leave(): Observable<boolean>;

  /** Asks as this group does, for a group below it */
  ask: AskAboutDrafts;

  /** Takes this group out of its parent */
  dispose(): void;
}
