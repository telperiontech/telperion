import { BadRequestException, createParamDecorator, type ExecutionContext, PayloadTooLargeException } from '@nestjs/common';

/**
 * A JSON request body as {@link RawJsonBody} gives it: the bytes as they arrived, and their parsed JSON
 */
export interface RawJson<Json = unknown> {
  /** The body's bytes, e.g. to check a signature over them */
  raw: Buffer;
  /** The parsed body; not validated, so check its shape before use */
  json: Json;
}

/**
 * Options of {@link RawJsonBody}
 */
export interface RawJsonBodyOptions {
  /**
   * The largest body the route takes, in bytes: a larger one answers **413**. It can only be lower than the app's
   * body-parser limit (Express' default is 100 kB), which refuses larger bodies before the route runs.
   *
   * @default no limit of its own
   */
  limit?: number;
}

/** Reads a request's raw body and parses it, for {@link RawJsonBody} */
const rawJsonBody = createParamDecorator(({ limit = Infinity }: RawJsonBodyOptions, context: ExecutionContext): RawJson => {
  const { rawBody } = context.switchToHttp().getRequest<{ rawBody?: Buffer }>();

  if (!rawBody) {
    throw new BadRequestException('A JSON body is required (Content-Type: application/json); the app must be created with `rawBody: true`');
  }

  if (rawBody.length > limit) throw new PayloadTooLargeException();

  return { raw: rawBody, json: parseJson(rawBody) };
});

/** The JSON of a body; **400** when it is not JSON */
function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw new BadRequestException('The body is not valid JSON');
  }
}

/**
 * #### Raw JSON Body
 *
 * Parameter decorator for webhook routes: the request body's bytes as they arrived and their parsed JSON, so a
 * route can check a signature over the exact bytes (e.g. with `verifyWebhook` of `@telperion/node-utils/webhooks`)
 * and then read the payload.
 *
 * - no raw body: **400** (the request is not `application/json`, or the app was created without `rawBody: true`)
 * - a body larger than `limit`: **413**
 * - a body that is not JSON: **400**
 *
 * Create the app with `rawBody: true` (with `bootstrapService` of `@telperion/nest-pack/bootstrap`:
 * `application: { rawBody: true }`). Nest then keeps the raw body of JSON requests next to the parsed `@Body()`.
 * HTTP only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { RawJsonBody, type RawJson } from '@telperion/nest-pack/webhooks';
 * import { verifyWebhook } from '@telperion/node-utils/webhooks';
 *
 * @Controller('webhooks')
 * export class WebhooksController {
 *   @Post('paydesk')
 *   @HttpCode(204)
 *   receive(@RawJsonBody({ limit: 64 * 1024 }) body: RawJson, @Headers() headers: Record<string, string>) {
 *     verifyWebhook({ headers, body: body.raw, secrets: this.config.webhookSecret });
 *     return this.events.handle(body.json);
 *   }
 * }
 * ```
 * * * *
 * @param options The route's size limit
 * @returns A parameter decorator
 */
export function RawJsonBody(options: RawJsonBodyOptions = {}): ParameterDecorator {
  return rawJsonBody(options);
}
