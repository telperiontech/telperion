import { describeError } from '@telperion/js-utils/error/describe-error';
import type { Request } from 'express';

import { RegistryCredential } from './registry-credential';

/**
 * An error for a registry's log, without what must not be in one: the client's credentials, and the query of links,
 * where a signed link has its signature. The errors of this package hold neither; those of the product's callbacks
 * and storage might.
 *
 * Internal to this package: not exported.
 *
 * @param request The request that failed
 * @param error Its error
 * @returns The text to log
 */
export function describeRequestError(request: Request, error: unknown): string {
  const authorization = request.get('authorization');

  return [authorization?.trim().split(/\s+/)[1], RegistryCredential.of(authorization)]
    .flatMap(secret => secret || [])
    .reduce((text, secret) => text.replaceAll(secret, '[credentials]'), describeError(error))
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s"'<>]*/g, '$1');
}
