/**
 * A nodemailer transport that keeps every mail in memory instead of sending it, for tests of code that sends mail:
 * provide `createTransport(new MemoryMailTransport())` where the app gets its transporter, and assert on
 * {@link MemoryMailTransport.sent}. No network, no SMTP server.
 *
 * ```typescript
 * import { MemoryMailTransport } from '@telperion/node-utils/testing/mail';
 * import { createTransport } from 'nodemailer';
 *
 * const mails = new MemoryMailTransport();
 * const module = await Test.createTestingModule({ imports: [AppModule] })
 *   .overrideProvider(MAIL_TRANSPORT).useValue(createTransport(mails))
 *   .compile();
 *
 * // … invite someone …
 * expect(mails.sent.at(-1)).toMatchObject({ to: 'carol@example.com', subject: 'Invitation' });
 * ```
 *
 * Works with `nodemailer` 6 or later; it does not import it, so it adds no dependency.
 *
 * @template Data The mail options the app sends, e.g. nodemailer's `SendMailOptions`
 */
export class MemoryMailTransport<Data = MemoryMailTransport.Mail> {
  readonly name = 'memory';
  readonly version = '1';

  /**
   * Every mail handed to the transport, in order, as the options given to `sendMail` (defaults merged in)
   */
  readonly sent: Data[] = [];

  /**
   * Called by nodemailer for each mail: keeps it, and reports it as accepted
   */
  send(mail: MemoryMailTransport.Message<Data>, callback: (error: Error | null, info: MemoryMailTransport.Info) => void): void {
    this.sent.push(mail.data);
    callback(null, { envelope: mail.message.getEnvelope(), messageId: mail.message.messageId() });
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the mail types belong to MemoryMailTransport
export namespace MemoryMailTransport {
  /**
   * The fields of a mail most tests look at; pass nodemailer's `SendMailOptions` as `Data` for all of them
   */
  export interface Mail {
    readonly from?: unknown;
    readonly to?: unknown;
    readonly cc?: unknown;
    readonly bcc?: unknown;
    readonly subject?: unknown;
    readonly text?: unknown;
    readonly html?: unknown;
  }

  /**
   * Envelope addresses of a mail, as nodemailer builds them
   */
  export interface Envelope {
    readonly from: string | false;
    readonly to: string[];
  }

  /**
   * What nodemailer hands a transport: the mail's options and its built message
   */
  export interface Message<Data> {
    readonly data: Data;
    readonly message: {
      getEnvelope(): Envelope;
      messageId(): string;
    };
  }

  /**
   * What `sendMail` resolves to with this transport
   */
  export interface Info {
    readonly envelope: Envelope;
    readonly messageId: string;
  }
}
