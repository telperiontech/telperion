import { EnvFieldError } from './env-field-error';

/**
 * A list of people, by email or by OpenID Connect identity, as read by {@link EnvField.identities} (e.g. the
 * administrators of an instance)
 *
 * An entry is an email (`ops@example.com`, matched case-insensitively) or `<issuer URL>|<subject>`
 * (`https://idp.example.com|248289761001`, matched exactly). An identity is the stronger form: an email is only as
 * trustworthy as the provider that asserts it, while issuer and subject name one account of one provider.
 *
 * ```typescript
 * const admins = IdentityAllowlist.from(['ops@example.com', 'https://idp.example.com|248289761001']);
 *
 * admins.includes({ email: 'Ops@Example.com' }); // true
 * admins.includes({ email: 'dev@example.com', issuer: 'https://idp.example.com', subject: '248289761001' }); // true
 * ```
 */
export class IdentityAllowlist {
  static readonly #EMAIL = /^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/;

  static #emailKey(email: string): string {
    return `email:${email.toLowerCase()}`;
  }

  static #identityKey(issuer: string, subject: string): string {
    return `oidc:${issuer}|${subject}`;
  }

  /** The key of one entry, or `null` when it is neither an email nor `<issuer URL>|<subject>` */
  static #entryKey(entry: string): string | null {
    const [issuer = '', subject = '', ...rest] = entry.split('|');
    const forms = [
      { valid: !entry.includes('|') && IdentityAllowlist.#EMAIL.test(entry), key: () => IdentityAllowlist.#emailKey(entry) },
      { valid: rest.length === 0 && URL.canParse(issuer) && subject.trim() !== '', key: () => IdentityAllowlist.#identityKey(issuer, subject) },
    ];

    return forms.find(({ valid }) => valid)?.key() ?? null;
  }

  /** The keys a candidate can be listed under: its email, and its identity when it has both issuer and subject */
  static #candidateKeys({ email, issuer, subject }: IdentityAllowlist.Candidate): string[] {
    return [
      ...[email].filter((value): value is string => !!value).map(IdentityAllowlist.#emailKey),
      ...[[issuer, subject]]
        .filter((pair): pair is [string, string] => pair.every(Boolean))
        .map(([iss, sub]) => IdentityAllowlist.#identityKey(iss, sub)),
    ];
  }

  /**
   * An allowlist of these entries
   *
   * @param entries Emails or `<issuer URL>|<subject>` identities, trimmed
   * @throws EnvFieldError when an entry is neither (without the entry in the message)
   */
  static from(entries: readonly string[]): IdentityAllowlist {
    const keys = entries.map(IdentityAllowlist.#entryKey);

    if (keys.includes(null)) {
      throw new EnvFieldError('must be a comma-separated list of emails or <issuer URL>|<subject> identities');
    }

    return new IdentityAllowlist(new Set(keys as string[]));
  }

  readonly #keys: ReadonlySet<string>;

  private constructor(keys: ReadonlySet<string>) {
    this.#keys = keys;
  }

  /** How many entries the list has (duplicates counted once); `0` lists nobody */
  get size(): number {
    return this.#keys.size;
  }

  /** Whether the list names the candidate, by email or by issuer and subject */
  includes(candidate: IdentityAllowlist.Candidate): boolean {
    return IdentityAllowlist.#candidateKeys(candidate).some((key) => this.#keys.has(key));
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the candidate type belongs to IdentityAllowlist
export namespace IdentityAllowlist {
  /** Who is asked about, e.g. a signed-in user; a missing field matches nothing */
  export interface Candidate {
    /** The user's email */
    readonly email?: string | null;
    /** The OpenID Connect issuer (`iss`) that signed the user in */
    readonly issuer?: string | null;
    /** The user's subject (`sub`) at that issuer */
    readonly subject?: string | null;
  }
}
