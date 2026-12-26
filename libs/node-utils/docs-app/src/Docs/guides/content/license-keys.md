## License Key
Offline license keys: `base64url(payload).base64url(signature)`, the payload being JSON and the signature Ed25519 over its bytes. The app verifies them with public keys only, so no license server is needed. Requires `rxjs` (7) for `recheck`.

The payload always has `validUntil` and `issuedAt` in seconds since the epoch (like JWT `exp` / `iat`); the rest is yours, read by the `parse` you pass after the signature verified.

```typescript
import { LicenseKey, LicenseError, type LicenseTerms } from '@telperion/node-utils/license';

interface License extends LicenseTerms {
  customer: string;
}

// Vendor side, once: keep the private key (PKCS#8 PEM) secret, ship the public key (raw 32 bytes, base64url) with the app
const { publicKey, privateKey } = LicenseKey.generateKeyPair();
const key = LicenseKey.sign<License>({ customer: 'Acme', issuedAt: 1_790_000_000, validUntil: 1_830_000_000 }, privateKey);

// App side
const options = {
  trustedKeys: [PUBLIC_KEY],
  parse: (payload: LicenseTerms & Record<string, unknown>): License => {
    if (typeof payload['customer'] !== 'string') throw new Error('customer must be a string');
    return payload as License;
  },
};

const license = LicenseKey.verify(process.env['LICENSE_KEY'], options); // throws LicenseError

// A running process notices expiry: emits the first LicenseError, then completes
LicenseKey.recheck(process.env['LICENSE_KEY'], options, 24 * 60 * 60 * 1000).subscribe((error) => shutDown(error.problem));
```

`verify` throws a `LicenseError` whose `problem` says why, and whose message never contains the key:

| `problem` | When |
| --- | --- |
| `malformed` | unset, or not two base64url segments with a 64-byte signature |
| `untrusted` | the signature verifies with none of `trustedKeys` (tampered, or signed with another key) |
| `invalid-payload` | signed, but not a JSON object with numeric `validUntil` and `issuedAt`, or `parse` threw (its message is kept) |
| `expired` | `validUntil` is not after `now` (default `Date.now()`; in `recheck`, the scheduler's time) |

## License Watch

`LicenseWatch` keeps a license status live in a long-running process. `watch(keys$, options)` verifies each new key of `keys$` (repeats and whitespace are ignored) and re-checks a working key every `recheckEvery` ms (one hour by default), so a new, removed or expired license is noticed without a restart. It emits a `LicenseStatus`: `{ state: 'valid', license }`, `{ state: 'grace', license, graceUntil }` (only with `grace`, see below), `{ state: 'missing' }` (no key) or `{ state: 'invalid', error, expiredLicense }` (a `LicenseError`, `expired` once a valid license ran out). Equal statuses in a row are emitted once. `status(key, options)` gives the status of a key now, without throwing.

Feed it a key that can change, e.g. one stored in Postgres and read again on `NOTIFY` with `PgNotifications.liveQuery`:

```typescript
import { LicenseWatch } from '@telperion/node-utils/license';
import { map } from 'rxjs';

const keys$ = notifications.liveQuery('licenses', () => licenses.findOneBy({ id: 1 })).pipe(map(row => row?.licenseKey));

LicenseWatch.watch(keys$, { trustedKeys: [VENDOR_PUBLIC_KEY], parse: payload => payload }).subscribe(status => {
  // status.state: 'valid' | 'grace' | 'missing' | 'invalid'
});
```

With `grace` (in ms), a license keeps working for some time after its end: its state is then `grace`, and `graceUntil` (seconds since the epoch, like `validUntil`) says until when. `license` is set in `valid` and `grace`, so `status.license` tells whether the app may work. `LicenseKey.verify` knows no grace period.

An expired status names the license that ended in `expiredLicense`, e.g. for an admin panel. `license` stays `null`, so it cannot pass for a valid one, and `expiredLicense` is `null` for every other problem (the payload cannot be trusted) and when `parse` cannot read it.

```typescript
import { days } from '@telperion/js-utils/time';

const status = LicenseWatch.status(key, { trustedKeys: [VENDOR_PUBLIC_KEY], parse, grace: days(14) });

if (status.state === 'grace') showWarning(`Works until ${new Date(status.graceUntil * 1000).toISOString()}`);
if (status.state === 'invalid' && status.expiredLicense) showExpired(status.expiredLicense.customer, status.expiredLicense.validUntil);
```

## License CLI

Vendors create the signing key and sign license keys with the `nu` binary, without writing code. Both commands need `rxjs` installed next to the package, as the `license` subpath does.

```bash
# Once: writes the private key (PKCS#8 PEM, mode 0600; an existing file is never overwritten)
# and prints the public key (raw 32 bytes, base64url) for the app's trustedKeys
npx nu license keypair --out vendor.pem

# Per customer: prints the license key
npx nu license sign --key vendor.pem --until 2027-12-31 --field customer="Acme Corp" --json-field seats=25 --json-field 'modules=["sso"]'
```

| Command | Options |
| --- | --- |
| `nu license keypair` | `--out <private.pem>` (required): where the private key is written |
| `nu license sign` | `--key <private.pem>` (required); `--until <ISO date>` (required): `validUntil`; `--issued <ISO date>`: `issuedAt` (default: now); `--field name=value`: a string field; `--json-field name=<JSON>`: a JSON field (both repeatable) |

The dates are ISO 8601 dates or date-times (`2027-12-31`, `2027-12-31T23:59:59Z`), signed in seconds since the epoch; `--until` must be after `--issued`. Fields may not be named `validUntil` or `issuedAt`. Only the public key and the license key are printed, never the private key; errors go to stderr with exit code 1.

The same from code, e.g. in a vendor's issuing script: `LicenseVendor.writeKeyPair(path)` and `LicenseVendor.issue({ privateKeyFile, validUntil, issuedAt, fields, jsonFields })`.

```typescript
import { LicenseVendor } from '@telperion/node-utils/license';

const key = await LicenseVendor.issue({ privateKeyFile: 'vendor.pem', validUntil: '2027-12-31', fields: ['customer=Acme'], jsonFields: ['seats=25'] });
```

To gate a NestJS service with these keys, see `LicenseGate` of [`@telperion/nest-pack/license`](https://github.com/telperiontech/telperion/tree/main/libs/nest-pack#licensing).
