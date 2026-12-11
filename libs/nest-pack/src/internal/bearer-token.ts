/**
 * The token of an `Authorization: Bearer <token>` header (the scheme is case-insensitive); `undefined` without one.
 *
 * Internal to this package: not exported.
 *
 * @param request A request with its headers
 * @returns The token
 */
export function bearerToken({ headers }: { headers: Record<string, string | string[] | undefined> }): string | undefined {
  const header = headers['authorization'];

  return (typeof header === 'string' ? /^Bearer +(\S+)$/i.exec(header) : null)?.[1];
}
