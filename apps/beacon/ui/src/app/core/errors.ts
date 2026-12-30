import { HttpErrorResponse } from '@angular/common/http';
import { errorOf } from '@telperion/js-utils/error';

/** Why Beacon's API refused a request: its body is `{ error, errors? }`. The single errors of a plan get lines of their own. */
export const apiErrors = errorOf(HttpErrorResponse, ({ error: body }) =>
  typeof body?.error === 'string' ? [body.error, ...(body.errors ?? [])].join('\n') : null,
);
