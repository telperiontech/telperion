import { Pipe, PipeTransform } from '@angular/core';

/**
 * Angular pipe that lists the keys of a `Map`, a `Set` or a plain object, so a template can loop over them.
 *
 * `null` and `undefined` give `[]`. An object's own keys include its symbol keys.
 *
 * @example
 * ```html
 * @for (key of settings | keys; track key) {
 *   <dt>{{ key }}</dt>
 * }
 * ```
 */
@Pipe({ name: 'keys', standalone: true })
export class KeysPipe implements PipeTransform {
  transform<K, V>(value: Map<K, V>): K[];
  transform<T>(value: Set<T>): T[];
  transform<K extends string, V>(value: Record<K, V>): K[];
  transform(value: null | undefined): never[];
  transform(value: Map<unknown, unknown> | Set<unknown> | Record<string, unknown> | null | undefined): unknown[] {
    if (value == null) {
      return [];
    }

    if (value instanceof Map || value instanceof Set) {
      return [...value.keys()];
    }

    if (typeof value === 'object') {
      return Reflect.ownKeys(value);
    }

    return [];
  }
}
