## Start only under a license

`LicenseGate.run(start, requirement)` starts a service only under a valid offline license and closes it when the license runs out. It is built on `LicenseWatch` of [`@telperion/node-utils/license`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#license-keys) (Ed25519 keys `base64url(payload).base64url(signature)`, verified with public keys only):

- The key is verified before `start` is called, so before the app is created. A refusal is logged as fatal and thrown as the key's `LicenseError`, and `start` is never called. Without a key, the service starts only when `required` is `false`; a missing key that is required is refused as `malformed` (`LicenseGate.MISSING`). A key that is set is always verified.
- A valid key logs `Licensed to <licensee> until <ISO date>`, `licensee(license)` naming the licensee. The key itself is never logged.
- After the start, the key is verified again on the watch's timer (`recheckEvery`, one hour by default; `scheduler` for tests). On the first refusal (e.g. `expired`) the app is closed with `app.close()` and `process.exitCode` is set to 1.
- With a `grace` period (in ms, e.g. `days(14)`), the service still starts and keeps running for that long after the end of the license. A warning names the licensee, the end and the day the service stops.

The requirement holds the `key`, `required`, `licensee` and the `LicenseWatchOptions` (`trustedKeys`, `parse`, `grace`, `recheckEvery`, `scheduler`). `start` may return anything with `close()`: the app of `bootstrapService`, a Nest application context, … The verdicts go to a Nest `Logger` with the context `License`, or to the `logger` passed as the third argument (`log`, `fatal` and optionally `warn` for the grace period).

```typescript
// main.ts
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { LicenseGate } from '@telperion/nest-pack/license';
import type { LicenseTerms } from '@telperion/node-utils/license';

interface License extends LicenseTerms {
  customer: string;
}

await LicenseGate.run(() => bootstrapService(AppModule, { title: 'Accounts', description: '…', defaultPort: 3000 }), {
  key: process.env['LICENSE_KEY'],
  required: process.env['DEPLOYMENT'] === 'on-premise',
  trustedKeys: [VENDOR_PUBLIC_KEY],
  parse: (payload): License => ({ ...payload, customer: String(payload['customer']) }),
  licensee: ({ customer }) => customer,
});
```

Vendors create the signing key pair and the license keys with `nu license keypair` and `nu license sign` of [`@telperion/node-utils`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#license-cli).
