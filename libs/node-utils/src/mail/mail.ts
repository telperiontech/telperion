import type { Readable } from 'node:stream';

/**
 * An address: `'ada@example.com'`, `'Ada <ada@example.com>'`, or its parts, which need no quoting
 */
export type MailAddress = string | { readonly name: string; readonly address: string };

/**
 * A file sent with a {@link Mail}
 */
export interface MailAttachment {
  readonly filename: string;
  readonly content: string | Buffer | Readable;
  /** The content type; by default the one of the file name's extension */
  readonly contentType?: string;
  /** Names the file for the HTML part, which shows it with `<img src="cid:…">` */
  readonly cid?: string;
}

/**
 * A mail to send with `MailSender`
 */
export interface Mail {
  readonly to: MailAddress | MailAddress[];
  readonly subject: string;
  readonly text?: string;
  readonly html?: string;
  /** Who sends it, instead of the sender's own `from` */
  readonly from?: MailAddress;
  readonly cc?: MailAddress | MailAddress[];
  readonly bcc?: MailAddress | MailAddress[];
  readonly replyTo?: MailAddress | MailAddress[];
  readonly headers?: Readonly<Record<string, string>>;
  readonly attachments?: readonly MailAttachment[];
}
