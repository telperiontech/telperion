import type { JWK } from 'jose';
import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * A token signing key of the service that owns the schema, one row per key. Keys form one line of
 * generations: the newest active one signs, the ones before it stay published until their tokens have expired
 * (see `SigningKeySchedule`). The private key is encrypted at rest (AES-256-GCM, bound to the `kid`).
 *
 * List it among the service's TypeORM entities. The library ships no migration; the service's own migration creates
 * the table (Postgres):
 *
 * ```sql
 * CREATE TABLE signing_key (
 *   kid          text        PRIMARY KEY,
 *   generation   integer     NOT NULL UNIQUE,
 *   private_key  text        NOT NULL,
 *   public_key   jsonb       NOT NULL,
 *   created_at   timestamptz NOT NULL,
 *   activates_at timestamptz NOT NULL
 * );
 * ```
 */
@Entity({ name: 'signing_key' })
export class SigningKeyRecord {
  /** The `kid` in token headers and in the JWKS. */
  @PrimaryColumn({ type: 'text' })
  kid!: string;

  /** 1 for the first key, one more for each successor. Unique, so concurrent instances add each successor once. */
  @Column({ type: 'integer', unique: true })
  generation!: number;

  /** PKCS#8 PEM of the RSA private key, encrypted (`v1.<iv>.<tag>.<ciphertext>`). */
  @Column({ name: 'private_key', type: 'text' })
  privateKey!: string;

  /** The public key as served in the JWKS (`kid`, `alg`, `use` included). */
  @Column({ name: 'public_key', type: 'jsonb' })
  publicKey!: JWK;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** From here on the key signs (until its successor activates). Published from `createdAt`, so verifiers know it first. */
  @Column({ name: 'activates_at', type: 'timestamptz' })
  activatesAt!: Date;
}
