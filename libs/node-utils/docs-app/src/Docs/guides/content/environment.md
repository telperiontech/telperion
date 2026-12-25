## Define Env
Validates environment variables at startup and fails fast on missing or weak ones. `defineEnv(rules)` returns a validator that checks every rule, throws one `EnvValidationError` listing all problems (`error.problems`), and returns the environment when it is valid (unchanged, unless it has [typed fields](/node-utils/guides/environment#typed-fields)). Its signature fits NestJS `ConfigModule.forRoot({ validate })`.

```typescript
import { defineEnv } from '@telperion/node-utils/env';

const validateEnv = defineEnv({
  required: ['JWT_SECRET', 'DB_HOST'],
  production: {
    required: ['TOKEN_ENCRYPTION_KEY'],
    secrets: {
      JWT_SECRET: { minLength: 32, placeholders: ['change-me-in-production'], distinctFrom: ['ADMIN_JWT_SECRET'] },
    },
  },
});

ConfigModule.forRoot({ validate: validateEnv }); // NestJS
validateEnv(process.env); // anywhere else
```

```text
EnvValidationError: Invalid environment variables:
- DB_HOST is required
- JWT_SECRET must be at least 32 characters
```

- `required`: variables that must be set. Unset, empty and whitespace-only values count as missing
- `secrets`: checks of a secret, applied when it is set (list it in `required` too to require it): `minLength`, `placeholders` (refused values such as `'change-me'`) and `distinctFrom` (other variables it must not equal, e.g. another service's secret)
- `production`: more `required` and `secrets` rules, applied on top of the others when `NODE_ENV` is exactly `'production'`
- Values are compared trimmed. Messages name variables, never their values, so the error can be logged

### Typed fields
`fields` turn variables into the values the app uses. The validator then returns a copy in which each field holds what its parser returned (without `fields` the environment is returned unchanged, as before). A value a parser can't read is one more problem in the same `EnvValidationError`.

```typescript
import { defineEnv, EnvField, type EnvOf, parseTrustProxy } from '@telperion/node-utils/env';

export const validateEnv = defineEnv({
  required: ['JWT_SECRET', 'DB_HOST'],
  production: { required: ['TOKEN_ENCRYPTION_KEY'] },
  fields: {
    PORT: EnvField.number(3000),
    DB_PORT: EnvField.number(5432),
    DB_SSL: EnvField.boolean(false),
    CORS_ORIGIN: EnvField.list(),
    REDIS_HOST: EnvField.string('localhost'),
    TRUST_PROXY: parseTrustProxy,
  },
});

export type Env = EnvOf<typeof validateEnv>;
// { JWT_SECRET: string; DB_HOST: string; TOKEN_ENCRYPTION_KEY?: string; PORT: number; DB_PORT: number;
//   DB_SSL: boolean; CORS_ORIGIN: string[]; REDIS_HOST: string; TRUST_PROXY: boolean | number | string | undefined }

ConfigModule.forRoot({ validate: validateEnv });

constructor(config: ConfigService<Env, true>) {
  config.get('DB_PORT', { infer: true }); // number
}

const env = validateEnv(process.env); // outside NestJS: env.CORS_ORIGIN is string[]
```

| Parser | Reads | Unset without fallback | Problem |
| --- | --- | --- | --- |
| `EnvField.string(fallback?)` | the text | `undefined` | |
| `EnvField.number(fallback?)` | a finite number: `5432`, `0.5`, `1e3` | `undefined` | `must be a number` |
| `EnvField.boolean(fallback?)` | `true`/`false` in any case, `1`/`0` | `undefined` | `must be true or false` |
| `EnvField.url(fallback?)` | an `http` or `https` address, without trailing slashes: `https://api.example.com/` is `https://api.example.com` | `undefined` | `must be an http or https URL` |
| `EnvField.list(fallback = [])` | comma-separated items, trimmed, empty ones dropped | `[]` | |
| `EnvField.hosts(fallback = [])` | comma-separated hosts, IP addresses or `*.<domain>` wildcards, as a [`HostAllowlist`](/node-utils/guides/network#host-allowlist) | an empty list, which admits every host | `must be a comma-separated list of hosts, IP addresses or *.<domain> wildcards` |
| `EnvField.identities(fallback = [])` | comma-separated emails or `<issuer URL>\|<subject>` identities, as an [`IdentityAllowlist`](/node-utils/guides/environment#identity-allowlist) | an empty list | `must be a comma-separated list of emails or <issuer URL>\|<subject> identities` |

- Any `(value: string | undefined) => T` function is a parser. It gets the trimmed value, or `undefined` when the variable is unset, empty or whitespace only. To report a value it can't read, it throws `new EnvFieldError('must be …')`, reported as `'<NAME> must be …'`; any other error is reported as `'<NAME> is invalid'`, so a value in an error message never reaches the log
- Types are derived from the rules when they are written inline in the `defineEnv` call: `required` variables are `string`, variables only required in production or only checked as `secrets` are optional `string`s, fields have their parser's type, without `undefined` when they are `required` too. Rules kept in a variable typed `EnvRules` give no names
- Variables the rules don't name keep their type in the result

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a small app that calls node-utils unchanged: the request body is the environment, and the app answers with what `validateEnv` returned, or with the problems of its `EnvValidationError`.

<!-- demo: env -->

## Parse Trust Proxy
Reads a `TRUST_PROXY` variable as the value of Express' `trust proxy` setting: unset or blank → `undefined` (keep Express' default), `'true'`/`'false'` → boolean, digits → number of hops, anything else → the trimmed text (`'loopback, uniquelocal'`, a list of subnets). It is a parser, so it can be a field of `defineEnv`.

```typescript
import { parseTrustProxy } from '@telperion/node-utils/env';

const trustProxy = parseTrustProxy(process.env['TRUST_PROXY']); // or env.TRUST_PROXY with the field above

if (trustProxy !== undefined) {
  app.set('trust proxy', trustProxy);
}
```

## Identity Allowlist
`EnvField.identities()` reads a list of people from one variable (e.g. the administrators of an instance): comma-separated emails or OpenID Connect identities written as `<issuer URL>|<subject>`. It returns an `IdentityAllowlist` whose `includes({ email, issuer, subject })` matches emails case-insensitively and identities exactly; any field may be missing or `null`. An identity is the stronger form: an email is only as trustworthy as the provider that asserts it, while issuer and subject name one account of one provider. An entry that is neither makes the variable invalid, and the message never contains it.

```typescript
import { defineEnv, EnvField } from '@telperion/node-utils/env';

const env = defineEnv({ fields: { ADMINS: EnvField.identities() } })(process.env);
// ADMINS=ops@example.com, https://idp.example.com|248289761001

env.ADMINS.includes({ email: 'Ops@Example.com' }); // true
env.ADMINS.includes({ email: 'dev@example.com', issuer: 'https://idp.example.com', subject: '248289761001' }); // true
env.ADMINS.size; // 2; 0 when the variable is unset
```

`IdentityAllowlist.from(entries)` builds one from a list without the environment.

## Substitute Env
Replaces `${NAME}` references in every string of a parsed configuration (e.g. YAML) with environment variables. It works on the parsed value, so comments are ignored and a value can't change the structure. Only `${NAME}` is recognized: bcrypt hashes like `$2b$10$...` are untouched. Unset or empty variables throw one `EnvValidationError` that names each of them, never a value.

```typescript
import { substituteEnv } from '@telperion/node-utils/env';
import { parse } from 'yaml';

const config = substituteEnv(parse(await readFile('config.yaml', 'utf8'))); // secret: ${WEB_CLIENT_SECRET}
```

Arrays and plain objects are walked; other values (numbers, `null`, class instances) are kept as they are. The second parameter is the environment (default `process.env`).
