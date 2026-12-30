## Mail Sender
Sends mail over SMTP with [nodemailer](https://nodemailer.com). An app that may run without a mail server calls it all the same: with mail off, every mail is `'skipped'`. Requires `nodemailer` (6 or later) in your project.

```typescript
import { MailSender, Smtp } from '@telperion/node-utils/mail';

const mail = new MailSender(Smtp.from(process.env));

await mail.verify(); // at startup: rejects when the server cannot be used
await mail.send({ to: 'ada@example.com', subject: 'Welcome', text: 'Hello Ada' }); // 'sent' or 'skipped'
```

- `send(mail)` tells three ends apart: `'sent'` once the server took the mail, `'skipped'` when mail is off, and nodemailer's error when the server refuses it or cannot be reached. Nothing is logged and nothing is retried
- `verify()` connects and signs in without sending a mail; with mail off it does nothing
- `enabled`: whether mails reach a server
- `new MailSender({ transport, from })` takes anything nodemailer's `createTransport` takes, `new MailSender(null)` turns mail off. In tests, `transport` is a `MemoryMailTransport` of `@telperion/node-utils/testing/mail`

`Smtp.from(env)` reads the server, and is `null` (mail is off) without `SMTP_URL` and `SMTP_HOST`:

| Variable | Meaning |
| --- | --- |
| `SMTP_URL` | `smtp://user:password@smtp.example.com:587`, or `smtps://…` for TLS from the start. Used instead of the parts below |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | The server in parts. The port is 465 with `SMTP_SECURE=true`, else 587, when unset |
| `SMTP_SECURE` | TLS from the start instead of STARTTLS; `true` for port 465 when unset |
| `SMTP_REQUIRE_TLS` | Refuse to send without TLS. When unset, `true` as soon as there is a user, whose password would travel readable; a local mail catcher without a user needs nothing |
| `MAIL_FROM` | The sender of every mail that does not name one, e.g. `Acme <no-reply@example.com>`. Required when mail is on |

It throws an `EnvValidationError` that names variables, never values. Spread `Smtp.envFields` into the `fields` of `defineEnv` to find mistakes at startup along with the others. A server that hangs is given up after 10 seconds without a connection and 30 seconds without an answer; nodemailer alone waits for minutes.
