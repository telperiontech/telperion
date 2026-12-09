import { minutes } from '@telperion/js-utils/time/minutes';

/** How a service rotates its signing keys (milliseconds). */
export interface SigningKeyPolicy {
  /** How long a key signs before its successor takes over, e.g. 30 days. */
  rotationMs: number;
  /**
   * How long a retired key stays published: the longest a token it signed can still be checked against it (its
   * lifetime, or longer where expired tokens still count, like the idp's `id_token_hint`), plus clock skew.
   */
  retentionMs: number;
}

/** What the schedule needs to know about a key. */
export interface ScheduledKey {
  generation: number;
  activatesAt: Date;
}

/** Where a key is in its life at a moment. */
export type SigningKeyState = 'pending' | 'current' | 'retired' | 'expired';

/**
 * Why a key may be added: the `schedule` (only when one is due), or a rotation by command, whose successor signs
 * after {@link SigningKeySchedule.LEAD} (`rotate`) or at once (`rotate-now`).
 */
export type KeyRequest = 'schedule' | 'rotate' | 'rotate-now';

/** The next key to add: its generation and when it starts signing. */
export interface PlannedKey {
  generation: number;
  activatesAt: Date;
}

/**
 * The life of signing keys, derived from their generations and activation times alone (no stored status):
 *
 * - A new key is **published** at once and **activates** (starts signing) {@link SigningKeySchedule.LEAD} later, so
 *   every verifier has it in its cached JWKS before the first token with its `kid` arrives. The very first key
 *   activates at once: nobody signs before it.
 * - The **current** key is the newest one that has activated.
 * - A key **retires** when its successor activates, and stays published for `retentionMs` after that, then
 *   **expires**: it leaves the JWKS and its row is deleted.
 * - A successor is added `LEAD` before the current key has signed for `rotationMs`.
 *
 * Keys are given in any order; functions sort by generation.
 */
export class SigningKeySchedule {
  /**
   * Publication ahead of activation. Longer than verifiers keep a JWKS: `jose`'s remote key sets refetch after
   * 10 minutes, the JWKS response may be cached for 5, and instances reload their keys every minute.
   */
  static readonly LEAD = minutes(20);

  /** Margin for clocks that differ between instances and verifiers. */
  static readonly CLOCK_SKEW = minutes(1);

  /** The key that signs at `now`; `undefined` only before the first key exists. */
  static current<K extends ScheduledKey>(keys: readonly K[], now: Date): K | undefined {
    return SigningKeySchedule.#sorted(keys)
      .filter((key) => key.activatesAt <= now)
      .at(-1);
  }

  /** The key's state at `now`. */
  static state(keys: readonly ScheduledKey[], key: ScheduledKey, now: Date, policy: SigningKeyPolicy): SigningKeyState {
    const retiresAt = SigningKeySchedule.retiresAt(keys, key, now);
    const states: [boolean, SigningKeyState][] = [
      [key.activatesAt > now, 'pending'],
      [retiresAt === null, 'current'],
      [retiresAt !== null && retiresAt.getTime() + policy.retentionMs > now.getTime(), 'retired'],
    ];

    return states.find(([applies]) => applies)?.[1] ?? 'expired';
  }

  /** When the key stops signing: when the next key activated by `now` takes over; `null` while it is the newest active one. */
  static retiresAt(keys: readonly ScheduledKey[], key: ScheduledKey, now: Date): Date | null {
    const successor = SigningKeySchedule.#sorted(keys).find((other) => other.generation > key.generation && other.activatesAt <= now);

    return successor?.activatesAt ?? null;
  }

  /** Until when the key is published; `null` while it has not retired. */
  static publishedUntil(keys: readonly ScheduledKey[], key: ScheduledKey, now: Date, policy: SigningKeyPolicy): Date | null {
    const retiresAt = SigningKeySchedule.retiresAt(keys, key, now);

    return retiresAt && new Date(retiresAt.getTime() + policy.retentionMs);
  }

  /** The keys in the JWKS at `now`: pending, current and retired ones, oldest first. */
  static published<K extends ScheduledKey>(keys: readonly K[], now: Date, policy: SigningKeyPolicy): K[] {
    return SigningKeySchedule.#sorted(keys).filter((key) => SigningKeySchedule.state(keys, key, now, policy) !== 'expired');
  }

  /** The keys to delete at `now`: retired longer than `retentionMs`. */
  static expired<K extends ScheduledKey>(keys: readonly K[], now: Date, policy: SigningKeyPolicy): K[] {
    return keys.filter((key) => SigningKeySchedule.state(keys, key, now, policy) === 'expired');
  }

  /**
   * The key to add at `now`, or `null` when none is due. The first key activates at once. On `schedule`, a successor
   * is due `LEAD` before the newest key has signed for `rotationMs`; a command adds one whenever it runs. A successor
   * activates `LEAD` after it is added, or at once on `rotate-now`.
   */
  static next(keys: readonly ScheduledKey[], now: Date, policy: SigningKeyPolicy, request: KeyRequest = 'schedule'): PlannedKey | null {
    const newest = SigningKeySchedule.#sorted(keys).at(-1);
    const rotatesAt = newest && request === 'schedule' ? newest.activatesAt.getTime() + policy.rotationMs - SigningKeySchedule.LEAD : Number.NEGATIVE_INFINITY;
    const lead = newest && request !== 'rotate-now' ? SigningKeySchedule.LEAD : 0;

    return rotatesAt <= now.getTime() ? { generation: (newest?.generation ?? 0) + 1, activatesAt: new Date(now.getTime() + lead) } : null;
  }

  static #sorted<K extends ScheduledKey>(keys: readonly K[]): K[] {
    return [...keys].sort((a, b) => a.generation - b.generation);
  }
}
