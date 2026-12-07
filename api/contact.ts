import type { IncomingMessage, ServerResponse } from 'node:http';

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

    const name = String(body.name || '').trim().slice(0, 120);
    const email = String(body.email || '').trim().slice(0, 200);
    const subject = String(body.subject || '').trim().slice(0, 200);
    const message = String(body.message || '').trim().slice(0, 5000);

    if (!name || !email || !subject || !message) {
      return sendJson(res, 400, { error: 'Missing required fields' });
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
  } catch {
    return sendJson(res, 200, { ok: true, emailed: false });
  }
}
