import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';

import { MemoryMailTransport } from '../testing/mail';
import { MailSender } from './mail-sender';
import { Smtp } from './smtp';

const welcome = { to: 'ada@example.com', subject: 'Welcome', text: 'Hello Ada' };

/**
 * Just enough of an SMTP server to take a mail, or to refuse every recipient
 */
async function smtpServer(recipientAnswer: string): Promise<{ server: Server; env: Record<string, string>; received: string[] }> {
  const received: string[] = [];
  const answers: readonly [RegExp, string][] = [
    [/^EHLO/, '250 localhost'],
    [/^RCPT/, recipientAnswer],
    [/^DATA/, '354 Go on'],
    [/^QUIT/, '221 Bye'],
    [/^(MAIL|RSET|\.\r)/m, '250 OK'],
  ];
  const server = createServer((socket: Socket) => {
    socket.write('220 localhost\r\n');
    socket.on('error', () => undefined);
    socket.on('data', data => {
      received.push(String(data));
      answers.filter(([command]) => command.test(String(data))).slice(0, 1).forEach(([, answer]) => socket.write(`${answer}\r\n`));
    });
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));

  return { server, received, env: { SMTP_URL: `smtp://127.0.0.1:${(server.address() as AddressInfo).port}`, MAIL_FROM: 'App <app@example.com>' } };
}

describe('MailSender', () => {
  it('should skip mails when mail is off', async () => {
    const mail = new MailSender(null);

    expect(mail.enabled).toBe(false);
    await expect(mail.send(welcome)).resolves.toBe('skipped');
    await expect(mail.verify()).resolves.toBeUndefined();
  });

  it('should send through a transport, from the sender unless the mail names one', async () => {
    const mails = new MemoryMailTransport();
    const mail = new MailSender({ transport: mails, from: 'app@example.com' });

    expect(mail.enabled).toBe(true);
    await expect(mail.send(welcome)).resolves.toBe('sent');
    await mail.send({ ...welcome, from: { name: 'Support', address: 'support@example.com' } });

    expect(mails.sent).toEqual([
      expect.objectContaining({ ...welcome, from: 'app@example.com' }),
      expect.objectContaining({ from: { name: 'Support', address: 'support@example.com' } }),
    ]);
  });

  it('should send over SMTP', async () => {
    const { server, env, received } = await smtpServer('250 OK');
    const mail = new MailSender(Smtp.from(env));

    await expect(mail.verify()).resolves.toBeUndefined();
    await expect(mail.send(welcome)).resolves.toBe('sent');
    server.close();

    expect(received.join('')).toContain('MAIL FROM:<app@example.com>');
    expect(received.join('')).toContain('Subject: Welcome');
  });

  it('should reject when the server refuses the mail', async () => {
    const { server, env } = await smtpServer('550 No such person');

    await expect(new MailSender(Smtp.from(env)).send(welcome)).rejects.toThrow('No such person');
    server.close();
  });

  it('should reject when the server cannot be reached', async () => {
    const { server, env } = await smtpServer('250 OK');
    await new Promise(resolve => server.close(resolve));

    const mail = new MailSender(Smtp.from(env));

    await expect(mail.send(welcome)).rejects.toThrow('ECONNREFUSED');
    await expect(mail.verify()).rejects.toThrow('ECONNREFUSED');
  });
});
