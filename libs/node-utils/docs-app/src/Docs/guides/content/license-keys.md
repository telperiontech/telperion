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

`LicenseWatch` keeps a license status live in a long-running process. `watch(keys$, options)` verifies each new key of `keys$` (repeats and whitespace are ignored) and re-checks a valid key every `recheckEvery` ms (one hour by default), so a new, removed or expired license is noticed without a restart. It emits a `LicenseStatus`: `{ state: 'valid', license }`, `{ state: 'missing' }` (no key) or `{ state: 'invalid', error }` (a `LicenseError`, `expired` once a valid license ran out). Equal statuses in a row are emitted once. `status(key, options)` gives the status of a key now, without throwing.

Feed it a key that can change, e.g. one stored in Postgres and read again on `NOTIFY` with `PgNotifications.liveQuery`:

```typescript
import { LicenseWatch } from '@telperion/node-utils/license';
import { map } from 'rxjs';

const keys$ = notifications.liveQuery('licenses', () => licenses.findOneBy({ id: 1 })).pipe(map(row => row?.licenseKey));

LicenseWatch.watch(keys$, { trustedKeys: [VENDOR_PUBLIC_KEY], parse: payload => payload }).subscribe(status => {
  // status.state: 'valid' | 'missing' | 'invalid'
});
```
