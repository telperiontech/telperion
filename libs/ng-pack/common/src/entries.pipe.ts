import { Pipe, PipeTransform } from '@angular/core';

/** An entry of the `entries` pipe */
export interface KeyValue<K, V> {
  key: K;
  value: V;
}

/**
 * Angular pipe that lists the entries of a `Map`, a `Set` or a plain object as `{ key, value }` pairs,
 * in insertion order (unlike Angular's `keyvalue` pipe, which sorts them).
 *
 * `null` and `undefined` give `[]`. A `Set`'s entries have the item as both key and value.
 *
 * @example
 * ```html
 * @for (entry of scores | entries; track entry.key) {
 *   <li>{{ entry.key }}: {{ entry.value }}</li>
 * }
 * ```
 */
@Pipe({ name: 'entries', standalone: true })
export class EntriesPipe implements PipeTransform {
  transform<K, V>(value: Map<K, V>): KeyValue<K, V>[];
  transform<T>(value: Set<T>): KeyValue<T, T>[];
  transform<K extends string | number | symbol, V>(value: Record<K, V>): KeyValue<K, V>[];
  transform(value: null | undefined): never[];
  transform(value: Map<unknown, unknown> | Set<unknown> | Record<string, unknown> | null | undefined): KeyValue<unknown, unknown>[] {
    if (value == null) {
      return [];
    }

    if (value instanceof Map || value instanceof Set) {
      return [...value.entries()].map(([key, val]) => ({ key, value: val }));
    }

    if (typeof value === 'object') {
      return Reflect.ownKeys(value).map(key => ({ key, value: value[key as keyof typeof value] }));
    }

    return [];
  }
}
