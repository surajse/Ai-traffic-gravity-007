import crypto from 'node:crypto';

export function verifyStandardWebhookSignature(
  rawBody: string,
  headers: {
    webhookId: string;
    webhookTimestamp: string;
    webhookSignature: string;
  },
  secret: string
): boolean {
  if (!headers.webhookId || !headers.webhookTimestamp || !headers.webhookSignature || !secret) {
    return false;
  }

  const keyBytes = secret.startsWith('whsec_')
    ? Buffer.from(secret.slice('whsec_'.length), 'base64')
    : Buffer.from(secret, 'utf8');

  const signedContent = `${headers.webhookId}.${headers.webhookTimestamp}.${rawBody}`;
  const expected = crypto
    .createHmac('sha256', keyBytes)
    .update(signedContent)
    .digest('base64');

  const candidates = headers.webhookSignature
    .split(' ')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1,'))
    .map((part) => part.slice(3));

  for (const sig of candidates) {
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }

  return false;
}
