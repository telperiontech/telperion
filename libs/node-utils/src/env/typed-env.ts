import type { EnvRules } from './env-rules';

/** The literal items of a list; none when it is not literal (e.g. typed as `string[]`) */
type Names<L> = L extends readonly (infer N extends string)[] ? (string extends N ? never : N) : never;

/** The literal keys of an object; none when it is a record of any key */
type Keys<O> = O extends object ? (string extends keyof O ? never : Extract<keyof O, string>) : never;

/** A property of an object, `undefined` when it has none */
type Prop<O, K extends string> = O extends { readonly [P in K]?: infer V } ? V : undefined;

type Production<R> = Prop<R, 'production'>;
type Fields<R> = NonNullable<Prop<R, 'fields'>>;
type FieldNames<R> = Keys<Fields<R>>;
type RequiredNames<R> = Exclude<Names<Prop<R, 'required'>>, FieldNames<R>>;
type OptionalNames<R> = Exclude<
  Names<Prop<Production<R>, 'required'>> | Keys<Prop<R, 'secrets'>> | Keys<Prop<Production<R>, 'secrets'>>,
  RequiredNames<R> | FieldNames<R>
>;
type Simplify<T> = { [K in keyof T]: T[K] } & {};

/**
 * The environment the validator of {@link defineEnv} returns for its rules:
 *
 * - `required` variables are `string`
 * - variables that are only required in production, or only have `secrets` checks, are optional `string`s
 * - `fields` have the types their parsers return, without `undefined` when they are `required` too: a parser returns
 *   `undefined` for an unset variable only
 *
 * Names are known when the rules are written inline in the `defineEnv` call (or `as const`); rules typed as
 * `EnvRules` give no names.
 */
export type TypedEnv<R extends EnvRules> = Simplify<
  { [K in RequiredNames<R>]: string } & { [K in OptionalNames<R>]?: string } & {
    [K in FieldNames<R>]: Fields<R>[K] extends (value: string | undefined) => infer T ? (K extends Names<Prop<R, 'required'>> ? Exclude<T, undefined> : T) : never;
  }
>;

/**
 * Validates an environment and returns it with the types of {@link TypedEnv}; the variables the rules don't
 * name keep their type. Fits NestJS `ConfigModule.forRoot({ validate })`.
 */
export interface EnvValidator<R extends EnvRules> {
  <E extends Record<string, unknown>>(env: E): TypedEnv<R> & Omit<E, keyof TypedEnv<R>>;
}

/**
 * The typed environment of a {@link defineEnv} validator, e.g. for NestJS `ConfigService<EnvOf<typeof validateEnv>, true>`
 */
export type EnvOf<V> = V extends EnvValidator<infer R> ? TypedEnv<R> : never;
