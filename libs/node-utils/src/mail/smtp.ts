import { seconds } from '@telperion/js-utils/time/seconds';

import { defineEnv } from '../env/define-env';
import { EnvField } from '../env/env-field';
import { EnvValidationError } from '../env/env-validation-error';
import type { MailSettings } from './mail-sender';

/**
 * The SMTP server of `MailSender`, read from the environment
 */
export abstract class Smtp {
  /**
   * The variables {@link Smtp.from} reads, for the `fields` of `defineEnv`, so mistakes show at startup along with
   * the others. All of them may be missing: mail is off then.
   */
  static readonly envFields = {
    /** `smtp://user:password@smtp.example.com:587`, or `smtps://…` for TLS from the start; used instead of the parts below */
    SMTP_URL: EnvField.string(),
    SMTP_HOST: EnvField.string(),
    /** `465` with `SMTP_SECURE=true`, else `587`, when unset */
    SMTP_PORT: EnvField.number(),
    /** TLS from the start instead of STARTTLS; `true` for port 465 when unset */
    SMTP_SECURE: EnvField.boolean(),
    /** Refuses to send without TLS; `true` when there is a user, whose password would travel readable, when unset */
    SMTP_REQUIRE_TLS: EnvField.boolean(),
    SMTP_USER: EnvField.string(),
    SMTP_PASSWORD: EnvField.string(),
    /** The sender of every mail, e.g. `Acme <no-reply@example.com>`; required when mail is on */
    MAIL_FROM: EnvField.string(),
  };

  /** Short, so a server that hangs does not hold a request for minutes, as nodemailer's own defaults do */
  static readonly #timeouts = { connectionTimeout: seconds(10), greetingTimeout: seconds(10), socketTimeout: seconds(30) };

  static readonly #read = defineEnv({ fields: Smtp.envFields });

  /**
   * The settings of `MailSender`, or `null` when neither `SMTP_URL` nor `SMTP_HOST` is set: mail is off
   *
   * @param env The environment, as it is (`process.env`) or already read with {@link Smtp.envFields}
   * @throws EnvValidationError for a value it cannot read, and for mail without `MAIL_FROM`; it names variables, never values
   */
  static from(env: Readonly<Record<string, unknown>>): MailSettings | null {
    const { SMTP_URL, SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_REQUIRE_TLS, SMTP_USER, SMTP_PASSWORD, MAIL_FROM } = Smtp.#read(env);
    const secure = SMTP_SECURE ?? SMTP_PORT === 465;
    const [server] = [
      ...(SMTP_URL === undefined ? [] : [{ options: { url: SMTP_URL }, user: Smtp.#url(SMTP_URL).username }]),
      ...(SMTP_HOST === undefined
        ? []
        : [{ options: { host: SMTP_HOST, port: SMTP_PORT ?? (secure ? 465 : 587), secure, ...(SMTP_USER === undefined ? {} : { auth: { user: SMTP_USER, pass: SMTP_PASSWORD ?? '' } }) }, user: SMTP_USER }]),
    ];

    return server === undefined
      ? null
      : {
          transport: { ...Smtp.#timeouts, ...server.options, requireTLS: SMTP_REQUIRE_TLS ?? Boolean(server.user) },
          from: MAIL_FROM ?? Smtp.#invalid('MAIL_FROM is required to send mail'),
        };
  }

  static #url(value: string): URL {
    const url = URL.parse(value);

    return url !== null && ['smtp:', 'smtps:'].includes(url.protocol) ? url : Smtp.#invalid('SMTP_URL must be an smtp or smtps URL');
  }

  static #invalid(problem: string): never {
    throw new EnvValidationError([problem]);
  }
}
