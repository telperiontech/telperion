import { randomToken } from './random-token';
import { sha256 } from './sha256';

/**
 * A new token from {@link issueToken}: show `token` once, store the rest
 */
export interface IssuedToken {
  /** The token itself, for its owner only: it can't be read back from `hash` */
  readonly token: string;
  /** The token's SHA-256 as hex (64 characters), to store and to find the token by */
  readonly hash: string;
  /** The start of the token, for lists: its prefix and first four random characters, e.g. `acme_q3mX` */
  readonly prefix: string;
}

/**
 * Issues an API token (a personal access token, an API key, an npm token) the way it should be kept: the token goes to
 * its owner once, and only its hash and its recognizable start are stored
 *
 * The prefix says whose token it is, also to secret scanners that look for leaked ones. The rest is a
 * {@link randomToken} with 256 bits of entropy, so a plain SHA-256 is enough to store it.
 *
 * ```typescript
 * import { issueToken, sha256 } from '@telperion/node-utils/crypto';
 *
 * const { token, hash, prefix } = issueToken('acme_');
 * await tokens.save({ hash, prefix, name: 'CI', userId }); // prefix: 'acme_q3mX'
 * return { token }; // 'acme_q3mX0v7...', shown once
 *
 * // later, with what the client sends
 * await tokens.findOneBy({ hash: sha256(presented, 'hex') });
 * ```
 *
 * @param prefix What the token starts with, e.g. `acme_`
 * @returns The token, its hash and its start
 */
export function issueToken(prefix: string): IssuedToken {
  const token = `${prefix}${randomToken()}`;

  return { token, hash: sha256(token, 'hex'), prefix: token.slice(0, prefix.length + 4) };
}
