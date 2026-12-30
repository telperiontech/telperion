import type { StoredDraft } from '@telperion/app-kit/draft';
import type { Observable } from 'rxjs';

/** What a stream that replays has now */
export function now<T>(source: Observable<T>): T {
  const values: T[] = [];

  source.subscribe(value => values.push(value)).unsubscribe();

  return values[values.length - 1];
}

/** A store in memory that answers at once, and what is in it */
export function memoryStore(kept: Record<string, StoredDraft> = {}, permanent = false) {
  const writes: (StoredDraft | null)[] = [];

  return {
    kept,
    writes,
    permanent,
    read: (key: string) => kept[key] ?? null,
    write: (key: string, draft: StoredDraft | null) => {
      writes.push(draft);
      delete kept[key];
      Object.assign(kept, draft && { [key]: JSON.parse(JSON.stringify(draft)) });
    },
  };
}
