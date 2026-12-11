import type { HttpException } from '@nestjs/common';

/**
 * A refusal option as a function of the request: a message becomes the given Nest exception, a function stays as it is.
 *
 * Internal to this package: not exported.
 *
 * @param answer The message, or a function that builds the exception for the request
 * @param exception The Nest exception for a message, e.g. `UnauthorizedException`
 * @returns A function that builds the exception for a request
 */
export function refusal<Request>(answer: string | ((request: Request) => HttpException), exception: new (message: string) => HttpException): (request: Request) => HttpException {
  return typeof answer === 'string' ? () => new exception(answer) : answer;
}
