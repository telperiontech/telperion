import { generateWebhookSecret, signWebhook, verifyWebhook, WebhookVerificationError, webhookSecretKey, webhookSignature } from './index';

// The example of the Standard Webhooks specification's reference libraries
const SPEC = {
  secret: 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw',
  id: 'msg_p5jXN8AQM9LWM0D4loKWxJek',
  timestamp: 1614265330,
  body: '{"test": 2432232314}',
  signature: 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=',
};

const refusal = (run: () => unknown): string | undefined => {
  try {
    run();
  } catch (error) {
    return error instanceof WebhookVerificationError ? error.reason : 'other';
  }
  return undefined;
};

describe('Standard Webhooks', () => {
  it('signs the specification example', () => {
    expect(webhookSignature(SPEC.secret, SPEC.id, SPEC.timestamp, SPEC.body)).toBe(SPEC.signature);
    expect(signWebhook({ id: SPEC.id, timestamp: SPEC.timestamp * 1000, body: SPEC.body, secrets: SPEC.secret })).toEqual({
      'webhook-id': SPEC.id,
      'webhook-timestamp': String(SPEC.timestamp),
      'webhook-signature': SPEC.signature,
    });
  });

  it('verifies the specification example, with Node or fetch headers', () => {
    const headers = { 'webhook-id': SPEC.id, 'webhook-timestamp': String(SPEC.timestamp), 'webhook-signature': SPEC.signature };
    const now = SPEC.timestamp * 1000 + 1000;

    expect(verifyWebhook({ headers, body: SPEC.body, secrets: SPEC.secret, now })).toEqual({ id: SPEC.id, timestamp: new Date(SPEC.timestamp * 1000) });
    expect(verifyWebhook({ headers: new Headers({ 'Webhook-Id': SPEC.id, 'Webhook-Timestamp': String(SPEC.timestamp), 'Webhook-Signature': SPEC.signature }), body: Buffer.from(SPEC.body), secrets: SPEC.secret, now }).id).toBe(SPEC.id);
  });

  it('round-trips with generated secrets, a default id and the current time', () => {
    const secret = generateWebhookSecret();
    const headers = signWebhook({ body: '{}', secrets: secret });

    expect(headers['webhook-id']).toMatch(/^msg_[A-Za-z0-9_-]{22}$/);
    expect(verifyWebhook({ headers, body: '{}', secrets: secret }).id).toBe(headers['webhook-id']);
  });

  it('signs with each secret and accepts a match with any of them', () => {
    const [current, previous, other] = [generateWebhookSecret(), generateWebhookSecret(), generateWebhookSecret()];
    const headers = signWebhook({ body: 'x', secrets: [current, previous] });

    expect(headers['webhook-signature'].split(' ')).toHaveLength(2);
    expect(() => verifyWebhook({ headers, body: 'x', secrets: previous })).not.toThrow();
    expect(() => verifyWebhook({ headers, body: 'x', secrets: [other, current] })).not.toThrow();
    expect(refusal(() => verifyWebhook({ headers, body: 'x', secrets: other }))).toBe('no-matching-signature');
  });

  it('ignores signatures of other versions', () => {
    const secret = generateWebhookSecret();
    const headers = signWebhook({ body: 'x', secrets: secret });

    expect(() => verifyWebhook({ headers: { ...headers, 'webhook-signature': `v1a,abc ${headers['webhook-signature']}` }, body: 'x', secrets: secret })).not.toThrow();
    expect(refusal(() => verifyWebhook({ headers: { ...headers, 'webhook-signature': headers['webhook-signature'].replace('v1,', 'v2,') }, body: 'x', secrets: secret }))).toBe(
      'no-matching-signature',
    );
  });

  it('refuses a changed body', () => {
    const secret = generateWebhookSecret();
    const headers = signWebhook({ body: '{"a":1}', secrets: secret });

    expect(refusal(() => verifyWebhook({ headers, body: '{"a": 1}', secrets: secret }))).toBe('no-matching-signature');
  });

  it('refuses a timestamp outside the tolerance, either way', () => {
    const secret = generateWebhookSecret();
    const headers = signWebhook({ body: 'x', secrets: secret, timestamp: 1_000_000_000_000 });

    expect(refusal(() => verifyWebhook({ headers, body: 'x', secrets: secret, now: 1_000_000_000_000 + 5 * 60 * 1000 + 1000 }))).toBe('timestamp-out-of-range');
    expect(refusal(() => verifyWebhook({ headers, body: 'x', secrets: secret, now: 1_000_000_000_000 - 5 * 60 * 1000 - 1000 }))).toBe('timestamp-out-of-range');
    expect(() => verifyWebhook({ headers, body: 'x', secrets: secret, now: 1_000_000_000_000 + 60_000, tolerance: 60_000 })).not.toThrow();
  });

  it('refuses missing headers and a timestamp that is not whole seconds', () => {
    const secret = generateWebhookSecret();
    const headers = signWebhook({ body: 'x', secrets: secret });

    expect(refusal(() => verifyWebhook({ headers: { ...headers, 'webhook-id': undefined }, body: 'x', secrets: secret }))).toBe('missing-header');
    expect(refusal(() => verifyWebhook({ headers: { ...headers, 'webhook-signature': '' }, body: 'x', secrets: secret }))).toBe('missing-header');
    expect(refusal(() => verifyWebhook({ headers: { ...headers, 'webhook-timestamp': '1.5' }, body: 'x', secrets: secret }))).toBe('invalid-timestamp');
  });

  it('refuses to sign without a secret', () => {
    expect(() => signWebhook({ body: 'x', secrets: [] })).toThrow(RangeError);
  });

  it('makes whsec_ secrets of the asked size and reads their key with or without the prefix', () => {
    const secret = generateWebhookSecret(24);

    expect(secret).toMatch(/^whsec_[A-Za-z0-9+/]+=*$/);
    expect(webhookSecretKey(secret)).toHaveLength(24);
    expect(webhookSecretKey(secret.slice('whsec_'.length))).toEqual(webhookSecretKey(secret));
    expect(() => generateWebhookSecret(0)).toThrow(RangeError);
  });
});
