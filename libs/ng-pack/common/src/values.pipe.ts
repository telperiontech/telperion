import { Pipe, PipeTransform } from '@angular/core';

/**
 * Angular pipe that lists the values of a `Map`, a `Set` or a plain object, so a template can loop over them.
 *
 * `null` and `undefined` give `[]`. An object's values are read from its own keys, symbol keys included.
 *
 * @example
 * ```html
 * @for (user of usersById | values; track user.id) {
 *   <li>{{ user.name }}</li>
 * }
 * ```
 */
@Pipe({ name: 'values', standalone: true })
export class ValuesPipe implements PipeTransform {
  transform<K, V>(value: Map<K, V>): V[];
  transform<T>(value: Set<T>): T[];
  transform<K extends string | number | symbol, V>(value: Record<K, V>): V[];
  transform(value: null | undefined): never[];
  transform(value: Map<unknown, unknown> | Set<unknown> | Record<string, unknown> | null | undefined): unknown[] {
    if (value == null) {
      return [];
    }

    if (value instanceof Map || value instanceof Set) {
      return [...value.values()];
    }

    if (typeof value === 'object') {
      return Reflect.ownKeys(value).map(key => value[key as keyof typeof value]);
    }

    return [];
  }
}
