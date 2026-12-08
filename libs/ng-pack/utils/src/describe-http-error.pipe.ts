import { Pipe, type PipeTransform } from '@angular/core';

import { describeHttpError, type DescribeHttpErrorOptions } from './describe-http-error';

/**
 * `{{ error | describeHttpError }}`: a failed request (or any thrown value) as {@link describeHttpError}
 * words it, with its options as the pipe's argument. Keep the options in one constant of the app, so
 * every template words the same codes the same way.
 *
 * @example
 * ```ts
 * readonly codes = ORGANIZATION_ERROR_CODES; // ErrorCodeMessages
 * ```
 * ```html
 * @if (members.error(); as error) {
 *   <p role="alert">{{ error | describeHttpError: { codes } }}</p>
 * }
 * ```
 */
@Pipe({ name: 'describeHttpError' })
export class DescribeHttpErrorPipe implements PipeTransform {
  transform(error: unknown, options?: DescribeHttpErrorOptions): string {
    return describeHttpError(error, options);
  }
}
