import type { IncomingMessage, ServerResponse } from 'node:http';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;
const rateLimitBuckets = new Map<string, number[]>();

function getClientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(',')[0].trim();
  }
  return String(req.socket?.remoteAddress || 'unknown').trim();
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const recent = (rateLimitBuckets.get(ip) || []).filter((ts) => ts > cutoff);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitBuckets.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateLimitBuckets.set(ip, recent);
  if (rateLimitBuckets.size > 500) {
    for (const [key, timestamps] of rateLimitBuckets.entries()) {
      const kept = timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) rateLimitBuckets.delete(key);
      else rateLimitBuckets.set(key, kept);
    }
  }
  return false;
}

function sanitizeHeaderLine(value: unknown, maxLen: number): string {
  return String(value || '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    if (String(body.website || '').trim()) {
      // Honeypot triggered: pretend success silently
      return sendJson(res, 200, { ok: true, emailed: false });
    }

    const clientIp = getClientIp(req);
    if (isRateLimited(clientIp)) {
      return sendJson(res, 429, { error: 'Too many requests. Please try again later.' });
    }

    const name = sanitizeHeaderLine(body.name, 120);
    const email = sanitizeHeaderLine(body.email, 200);
    const subject = sanitizeHeaderLine(body.subject, 200);
    const message = String(body.message || '').trim().slice(0, 5000);

    if (!name || !email || !subject || !message) {
      return sendJson(res, 400, { error: 'Missing required fields' });
    }
    if (!EMAIL_RE.test(email)) {
      return sendJson(res, 400, { error: 'Invalid email address' });
    }

    const resendKey = String(process.env.RESEND_API_KEY || '').trim();
    if (!resendKey) {
      return sendJson(res, 200, { ok: true, emailed: false });
    }

    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from:
          String(process.env.CONTACT_FROM_EMAIL || '').trim() ||
          'BIM Support <support@biminvoice.com>',
        to: [
          String(process.env.CONTACT_TO_EMAIL || '').trim() ||
            'support@biminvoice.com',
        ],
        reply_to: email,
        subject: `[BIM Web Support] ${subject}`,
        text: `From: ${name} <${email}>\n\n${message}`,
      }),
    });

    return sendJson(res, 200, { ok: true, emailed: emailRes.ok });
  } catch (err) {
    console.error('[Contact API] Request failed:', err instanceof Error ? err.message : 'unknown');
    return sendJson(res, 500, { ok: false, error: 'Unable to send message right now.' });
  }
}
