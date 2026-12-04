/**
 * Media type of the Prometheus text exposition format 0.0.4, for the `Content-Type` of a `/metrics` answer
 *
 * ```typescript
 * import { CONTENT_TYPE } from '@telperion/node-utils/promtext';
 *
 * response.setHeader('Content-Type', CONTENT_TYPE);
 * ```
 */
export const CONTENT_TYPE = 'text/plain; version=0.0.4; charset=utf-8';
