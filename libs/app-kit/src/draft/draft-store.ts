import { fromMaybeAsync, type MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import type { ReactiveStorage } from '@telperion/reactive-storage/reactive-storage';
import { map, take } from 'rxjs';

import type { TypedFields } from './draft.types';

/** What a store keeps of a draft: JSON */
export interface StoredDraft {
  /** The typed fields, each with the saved value the person started from */
  readonly fields: TypedFields;
}

/**
 * Where typed text is kept outside the page: the browser's storage, a phone's, a server. Write your own for any other
 * place; `keyValueDrafts` and `reactiveDrafts` are ready.
 */
export interface DraftStore {
  /** The draft kept under a key, `null` when there is none */
  read(key: string): MaybeAsync<StoredDraft | null>;
  /** Keeps a draft, `null` removes it. When it fails, the draft does not count as kept. */
  write(key: string, draft: StoredDraft | null): MaybeAsync<unknown>;
  /**
   * Whether drafts survive closing the tab or the app
   *
   * @default false
   */
  readonly permanent?: boolean;
}

/** Options of the ready stores */
export interface DraftStoreOptions {
  /**
   * Whether the storage survives closing the tab or the app, as `localStorage` does and `sessionStorage` does not
   *
   * @default false
   */
  permanent?: boolean;
}

/** `localStorage`, `sessionStorage`, React Native's `AsyncStorage` and whatever else has these three methods */
export interface KeyValueStorage {
  getItem(key: string): MaybeAsync<string | null>;
  setItem(key: string, value: string): MaybeAsync<unknown>;
  removeItem(key: string): MaybeAsync<unknown>;
}

/** What the keys of the ready stores start with, so that they never meet the app's own */
const PREFIX = 'draft-';

/**
 * Keeps drafts in a storage of text by key.
 *
 * ```ts
 * keyValueDrafts(() => sessionStorage);
 * keyValueDrafts(() => localStorage, { permanent: true });
 * keyValueDrafts(AsyncStorage, { permanent: true }); // React Native
 * ```
 *
 * @param storage The storage, or a function that gives it: `localStorage` cannot be read on a server, and throws
 * where the browser blocks it. Drafts are then not kept.
 * @param options Whether it survives closing
 */
export function keyValueDrafts(storage: KeyValueStorage | (() => KeyValueStorage), { permanent = false }: DraftStoreOptions = {}): DraftStore {
  const open = typeof storage === 'function' ? storage : () => storage;

  return {
    permanent,
    read: key => fromMaybeAsync(open().getItem(PREFIX + key)).pipe(map(text => JSON.parse(text ?? 'null') as StoredDraft | null)),
    write: (key, draft) => (draft ? open().setItem(PREFIX + key, JSON.stringify(draft)) : open().removeItem(PREFIX + key)),
  };
}

/**
 * Keeps drafts in a storage of `@telperion/reactive-storage`: IndexedDB, the storage of a browser extension and so on.
 * Each draft is a store of its own.
 *
 * ```ts
 * reactiveDrafts(new ReactiveIndexedDb('my-app'), { permanent: true });
 * ```
 */
export function reactiveDrafts(
  storage: Pick<ReactiveStorage, 'get' | 'set' | 'delete'>,
  { permanent = false }: DraftStoreOptions = {},
): DraftStore {
  return {
    permanent,
    read: key => storage.get<StoredDraft | null>(PREFIX + key, '', { fresh: true }).pipe(take(1)),
    write: (key, draft) => (draft ? storage.set(PREFIX + key, '', draft) : storage.delete(PREFIX + key)),
  };
}
