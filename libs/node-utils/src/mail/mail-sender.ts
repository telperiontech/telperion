import { createTransport } from 'nodemailer';

import type { Mail, MailAddress } from './mail';

/**
 * How a mail ended: the server took it, or mail is off
 */
export type MailOutcome = 'sent' | 'skipped';

/**
 * Where and as whom {@link MailSender} sends
 */
export interface MailSettings {
  /** What nodemailer's `createTransport` takes: SMTP options, or a transport such as `MemoryMailTransport` in tests */
  readonly transport: object;
  /** The sender of mails that do not name one */
  readonly from: MailAddress;
}

/**
 * What the sender needs of a nodemailer transporter
 */
interface Transporter {
  sendMail(mail: object): Promise<unknown>;
  verify(): Promise<unknown>;
}

/**
 * Sends mail over SMTP with [nodemailer](https://nodemailer.com). An app that may run without a mail server calls it
 * all the same: with mail off every mail is `'skipped'`.
 *
 * - {@link MailSender.send} tells the three ends apart: `'sent'`, `'skipped'`, or an error when the server refuses the
 *   mail or cannot be reached. Nothing is logged and nothing is retried.
 * - `Smtp.from` reads the server from the environment, with short timeouts, and TLS required once there is a password.
 *
 * ```typescript
 * import { MailSender, Smtp } from '@telperion/node-utils/mail';
 *
 * const mail = new MailSender(Smtp.from(process.env));
 *
 * await mail.verify(); // at startup: rejects when the server cannot be used
 * await mail.send({ to: 'ada@example.com', subject: 'Welcome', text: 'Hello Ada' }); // 'sent' or 'skipped'
 * ```
 *
 * In tests, keep the mails in memory:
 *
 * ```typescript
 * const mails = new MemoryMailTransport(); // '@telperion/node-utils/testing/mail'
 * const mail = new MailSender({ transport: mails, from: 'app@example.com' });
 * ```
 *
 * Requires `nodemailer` in your project.
 */
export class MailSender {
  /** Whether mails reach a server; `false` when mail is off */
  readonly enabled: boolean;

  readonly #use: (work: (transporter: Transporter) => Promise<unknown>) => Promise<MailOutcome>;

  /**
   * @param settings Where to send, e.g. from `Smtp.from`; `null` turns mail off
   */
  constructor(settings: MailSettings | null) {
    const transporters = settings === null ? [] : [createTransport(settings.transport, { from: settings.from as string }) as unknown as Transporter];

    this.enabled = transporters.length > 0;
    this.#use = work => Promise.all(transporters.map(work)).then(([...done]) => (done.length > 0 ? 'sent' : 'skipped'));
  }

  /**
   * Sends a mail
   *
   * @returns `'sent'` once the server took it, `'skipped'` when mail is off
   * @throws the error of nodemailer when the server refuses the mail or cannot be reached
   */
  send(mail: Mail): Promise<MailOutcome> {
    return this.#use(transporter => transporter.sendMail(mail));
  }

  /**
   * Connects to the server and signs in, without sending a mail; does nothing when mail is off
   *
   * @throws the error of nodemailer when the server cannot be used
   */
  async verify(): Promise<void> {
    await this.#use(transporter => transporter.verify());
  }
}
