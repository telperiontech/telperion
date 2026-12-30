import { inject, Injector, Pipe, type PipeTransform } from '@angular/core';

import { errorDescriber, type ErrorMessageOptions } from './error-messages';

/**
 * `{{ error | describeError }}`: an error in words for the user, as `errorDescriber` words it, with its options as the
 * pipe's argument. Rules of the app belong in `provideErrorMessages`, so every template says the same.
 *
 * @example
 * ```ts
 * readonly errors = httpErrors({ 404: 'This organization no longer exists.' });
 * ```
 * ```html
 * @if (members.error(); as error) {
 *   <p role="alert">{{ error | describeError: { errors } }}</p>
 * }
 * ```
 */
@Pipe({ name: 'describeError' })
export class DescribeErrorPipe implements PipeTransform {
  readonly #injector = inject(Injector);

  transform(error: unknown, options: ErrorMessageOptions = {}): string {
    return errorDescriber(options, this.#injector)(error);
  }
}
