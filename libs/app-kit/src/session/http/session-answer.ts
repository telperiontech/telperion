/** The answer of a server to a request that failed, as far as it tells something about the session */
export interface SessionAnswer {
  readonly status: number;
  /** The `code` of a JSON body, when it is a text */
  readonly code: string | undefined;
  /** The JSON body, `undefined` when there is none */
  readonly body: unknown;
}

/**
 * What a failed answer says about the session: `'session'` when the server does not accept it, the name of a facet that
 * is missing, or `undefined` for anything else
 */
export type ReadRefusal<Name extends string = never> = (answer: SessionAnswer) => 'session' | Name | undefined;

/** The answer with `status` and the parsed JSON `body` */
export function sessionAnswer(status: number, body: unknown): SessionAnswer {
  const code = (body as { code?: unknown } | null | undefined)?.code;

  return { status, body, code: typeof code === 'string' ? code : undefined };
}

/** The refusal read by default: status 401 is about the session */
export const readUnauthorized: ReadRefusal = ({ status }) => (status === 401 ? 'session' : undefined);
