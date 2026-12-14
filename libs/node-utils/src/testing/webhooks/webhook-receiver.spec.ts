import { signWebhook } from '@telperion/node-utils/webhooks/sign-webhook';
import { generateWebhookSecret } from '@telperion/node-utils/webhooks/webhook-secret';
import { WebhookVerificationError } from '@telperion/node-utils/webhooks/webhook-verification-error';
import { firstValueFrom, take, toArray } from 'rxjs';

import { WebhookReceiver } from './webhook-receiver';

interface Event {
  type: string;
  n?: number;
}

describe('WebhookReceiver', () => {
  let receiver: WebhookReceiver<Event>;
  const deliver = (event: Event, headers: Record<string, string> = {}, url = receiver.url) =>
    fetch(url, { method: 'POST', body: JSON.stringify(event), headers: { 'content-type': 'application/json', ...headers } });

  beforeEach(async () => {
    receiver = await WebhookReceiver.listen<Event>();
  });

  afterEach(() => receiver.close());

  it('should listen on a free port of 127.0.0.1, at /hook unless told otherwise', async () => {
    const other = await WebhookReceiver.listen({ path: '/webhooks/in' });

    expect(receiver.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/hook$/);
    expect(other.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/webhooks\/in$/);
    expect(other.url).not.toBe(receiver.url.replace('/hook', '/webhooks/in'));

    await other.close();
  });

  it('should keep each request with its method, path, headers, raw body and parsed body, and answer 204', async () => {
    const response = await deliver({ type: 'order.created', n: 1 }, { 'x-test': 'yes' });
    const [request] = await receiver.received(1);

    expect(response.status).toBe(204);
    expect(request).toMatchObject({ method: 'POST', path: '/hook', body: '{"type":"order.created","n":1}' });
    expect(request?.headers['x-test']).toBe('yes');
    expect(request?.data).toEqual({ type: 'order.created', n: 1 });
  });

  it('should keep requests to any path and of any method, also without a JSON body', async () => {
    await fetch(receiver.url.replace('/hook', '/elsewhere?x=1'), { method: 'PUT', body: 'plain' });

    const [request] = await receiver.received(1);

    expect(request).toMatchObject({ method: 'PUT', path: '/elsewhere?x=1', body: 'plain' });
    expect(() => request?.data).toThrow(SyntaxError);
  });

  it('should answer the queued statuses first, in order, then the default again', async () => {
    receiver.answer(500, 429);

    const first = await deliver({ type: 'a' });

    receiver.answer(503);

    const statuses = [first.status, (await deliver({ type: 'b' })).status, (await deliver({ type: 'c' })).status, (await deliver({ type: 'd' })).status];

    expect(statuses).toEqual([500, 429, 503, 204]);
  });

  it('should answer the default status it is given', async () => {
    const other = await WebhookReceiver.listen({ status: 200 });

    expect((await deliver({ type: 'a' }, {}, other.url)).status).toBe(200);

    await other.close();
  });

  it('should resolve as soon as enough requests have arrived, with every request so far', async () => {
    const waiting = receiver.received(2);

    await deliver({ type: 'a' });
    await deliver({ type: 'b' });

    expect((await waiting).map(request => request.data.type)).toEqual(['a', 'b']);

    await deliver({ type: 'c' });

    expect((await receiver.received(1)).map(request => request.data.type)).toEqual(['a', 'b', 'c']);
  });

  it('should answer at once with what has arrived when it waits for none', async () => {
    await expect(receiver.received(0)).resolves.toEqual([]);

    await deliver({ type: 'a' });

    await expect(receiver.received(0)).resolves.toHaveLength(1);
  });

  it('should count only the requests where keeps', async () => {
    const where = (request: { data: Event }) => request.data.type === 'b';
    const waiting = receiver.received(2, { where });

    await deliver({ type: 'a' });
    await deliver({ type: 'b', n: 1 });
    await deliver({ type: 'a' });
    await deliver({ type: 'b', n: 2 });

    expect((await waiting).map(request => request.data.n)).toEqual([1, 2]);
  });

  it('should reject when the time is up, saying how many arrived', async () => {
    await deliver({ type: 'a' });

    await expect(receiver.received(2, { timeout: 50 })).rejects.toThrow('Got 1 of 2 webhooks in 50 ms');
  });

  it('should emit the requests so far, then again after each new one', async () => {
    const lists = firstValueFrom(receiver.requests$.pipe(take(3), toArray()));

    await deliver({ type: 'a' });
    await deliver({ type: 'b' });

    expect((await lists).map(requests => requests.length)).toEqual([0, 1, 2]);
  });

  it('should verify a Standard Webhooks signature against the raw body', async () => {
    const secret = generateWebhookSecret();
    const body = JSON.stringify({ type: 'order.created' });

    await fetch(receiver.url, { method: 'POST', body, headers: signWebhook({ id: 'msg_1', body, secrets: secret }) });

    const [request] = await receiver.received(1);

    expect(request?.verify(secret).id).toBe('msg_1');
    expect(request?.verify([generateWebhookSecret(), secret]).timestamp).toBeInstanceOf(Date);
    expect(() => request?.verify(generateWebhookSecret())).toThrow(WebhookVerificationError);
    expect(() => request?.verify(secret, { now: Date.now() + 3_600_000 })).toThrow(WebhookVerificationError);
  });

  it('should stop listening when it is closed, and reject who still waits', async () => {
    const other = await WebhookReceiver.listen();
    const waiting = other.received(1);

    await other.close();

    await expect(waiting).rejects.toThrow();
    await expect(fetch(other.url, { method: 'POST' })).rejects.toThrow();
  });
});
