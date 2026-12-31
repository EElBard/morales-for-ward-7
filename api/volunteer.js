import { Resend } from 'resend';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BODY_BYTES = 32 * 1024;
const VALID_INVOLVEMENT = new Set([
  'yard-sign',
  'canvassing',
  'phone-banking',
  'host-event',
  'endorse',
  'updates',
]);

const INVOLVEMENT_LABELS = {
  'yard-sign': 'Request a Yard Sign',
  canvassing: 'Door Knocking / Neighborhood Walks',
  'phone-banking': 'Phone or Text Outreach',
  'host-event': 'Host a Backyard Listening Session',
  endorse: 'Endorse the Campaign',
  updates: 'General Campaign Updates',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function redirectSubmitted() {
  return new Response(null, {
    status: 303,
    headers: {
      Location: '/volunteer?submitted=1#signup-form',
      'Cache-Control': 'no-store',
    },
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function parseBody(request) {
  const clHeader = request.headers.get('content-length');
  if (clHeader) {
    const cl = parseInt(clHeader, 10);
    if (Number.isFinite(cl) && cl > MAX_BODY_BYTES) {
      const err = new Error('Payload too large.');
      err.status = 413;
      throw err;
    }
  }

  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  const accept = (request.headers.get('accept') || '').toLowerCase();
  const isJson = contentType.includes('application/json');
  const wantsJson = isJson || accept.includes('application/json');

  if (isJson) {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      const err = new Error('Payload too large.');
      err.status = 413;
      throw err;
    }
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Request body must be a JSON object.');
    }
    return { data: parsed, wantsJson: true };
  }

  if (
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data')
  ) {
    const formData = await request.formData();
    const data = { involvement: [] };
    let totalLen = 0;
    for (const [key, value] of formData.entries()) {
      const strVal = typeof value === 'string' ? value : '';
      totalLen += key.length + strVal.length;
      if (totalLen > MAX_BODY_BYTES) {
        const err = new Error('Payload too large.');
        err.status = 413;
        throw err;
      }
      if (key === 'involvement') {
        data.involvement.push(strVal);
      } else {
        data[key] = strVal;
      }
    }
    return { data, wantsJson };
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    const err = new Error('Payload too large.');
    err.status = 413;
    throw err;
  }
  if (!text.trim()) {
    throw new Error('Empty request body.');
  }
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Request body must be a JSON object.');
  }
  return { data: parsed, wantsJson: true };
}

function validateSubmission(raw) {
  const fields = {};

  const name = String(raw.name ?? '').trim();
  if (name.length < 2) {
    fields.name = 'Please enter your name (at least 2 characters).';
  } else if (name.length > 120) {
    fields.name = 'Name must be 120 characters or fewer.';
  }

  const email = String(raw.email ?? '').trim().toLowerCase();
  if (!email) {
    fields.email = 'Please enter your email address.';
  } else if (email.length > 200 || !EMAIL_RE.test(email)) {
    fields.email = 'Enter a valid email address (for example: you@example.com).';
  }

  const phone = String(raw.phone ?? '').trim();
  if (phone.length > 40) {
    fields.phone = 'Phone number must be 40 characters or fewer.';
  }

  const address = String(raw.address ?? '').trim();
  if (address.length > 240) {
    fields.address = 'Address or ZIP code must be 240 characters or fewer.';
  }

  const rawInv = Array.isArray(raw.involvement)
    ? raw.involvement
    : raw.involvement
      ? [raw.involvement]
      : [];
  const involvement = [...new Set(rawInv.map((v) => String(v).trim().toLowerCase()).filter((v) => VALID_INVOLVEMENT.has(v)))];

  const rawSms = raw.sms_opt_in ?? raw.smsOptIn;
  const smsOptIn =
    rawSms === true ||
    rawSms === 1 ||
    (typeof rawSms === 'string' && ['true', 'on', '1'].includes(rawSms.trim().toLowerCase()));

  const message = String(raw.message ?? '').trim();
  if (message.length > 2000) {
    fields.message = 'Message must be 2,000 characters or fewer.';
  }

  if (Object.keys(fields).length > 0) {
    return { ok: false, fields };
  }

  return {
    ok: true,
    value: { name, email, phone, smsOptIn, address, involvement, message },
  };
}

export async function POST(request) {
  let parsed;
  try {
    parsed = await parseBody(request);
  } catch (err) {
    if (err?.status === 413) {
      return json({ error: 'Request payload is too large.' }, 413);
    }
    return json({ error: 'Invalid request body.' }, 400);
  }

  const { data: raw, wantsJson } = parsed;

  // Offscreen honeypot check: silently succeed without emailing or storing.
  if (String(raw.website_hp ?? '').trim() !== '') {
    return wantsJson ? json({ ok: true, demo: true }, 200) : redirectSubmitted();
  }

  const validation = validateSubmission(raw);
  if (!validation.ok) {
    const firstError = Object.values(validation.fields)[0] || 'Please check the form fields.';
    return json({ error: firstError, fields: validation.fields }, 400);
  }

  const entry = validation.value;
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const toEmail = (process.env.CAMPAIGN_TO_EMAIL || '').trim();
  const fromEmail = (process.env.CAMPAIGN_FROM_EMAIL || 'Morales for Ward 7 <noreply@mail.bard.quest>').trim();

  // Safe portfolio demo mode when email env vars are unset
  if (!apiKey || !toEmail) {
    if (!wantsJson) {
      return redirectSubmitted();
    }
    return json(
      {
        ok: true,
        demo: true,
        message:
          'Sample signup validated! On a live campaign site, this submission is emailed directly to the campaign inbox via Resend.',
      },
      200
    );
  }

  const resend = new Resend(apiKey);
  const involvementList = entry.involvement.length
    ? entry.involvement.map((k) => INVOLVEMENT_LABELS[k] || k)
    : ['Not specified'];
  const smsStatus = entry.smsOptIn ? 'Yes (explicit consent checked)' : 'No';

  const text = [
    'New Campaign Volunteer / Supporter Signup',
    `Name: ${entry.name}`,
    `Email: ${entry.email}`,
    `Phone: ${entry.phone || 'Not provided'}`,
    `SMS Opt-In: ${smsStatus}`,
    `Address / ZIP: ${entry.address || 'Not provided'}`,
    `Ways to help: ${involvementList.join(', ')}`,
    '',
    'Message:',
    entry.message || '(None)',
  ].join('\n');

  const html = `
    <div style="font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#faf8f4;color:#132238;border-radius:14px;border:1px solid #ded8cc;">
      <p style="margin:0 0 6px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#c2412d;font-weight:700;">Campaign Signup Notification</p>
      <h1 style="margin:0 0 14px;font-size:21px;color:#132238;">New Supporter: ${escapeHtml(entry.name)}</h1>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#364152;">
        <strong>Email:</strong> ${escapeHtml(entry.email)}<br>
        <strong>Phone:</strong> ${escapeHtml(entry.phone || 'Not provided')}<br>
        <strong>SMS Opt-In:</strong> ${escapeHtml(smsStatus)}<br>
        <strong>Address / ZIP:</strong> ${escapeHtml(entry.address || 'Not provided')}<br>
        <strong>How they'd like to help:</strong> ${escapeHtml(involvementList.join(', '))}
      </p>
      ${entry.message ? `<div style="background:#ffffff;border:1px solid #e6e1d6;border-radius:10px;padding:12px 14px;font-size:14px;line-height:1.6;color:#132238;white-space:pre-wrap;">${escapeHtml(entry.message)}</div>` : ''}
    </div>
  `.trim();

  try {
    const { error } = await resend.emails.send({
      from: fromEmail,
      to: [toEmail],
      replyTo: entry.email,
      subject: `[Volunteer Signup] ${entry.name} — ${involvementList[0]}`,
      html,
      text,
    });

    if (error) {
      console.error('Resend volunteer email failed:', error);
      return json(
        { error: 'Could not deliver your signup right now. Please try emailing the campaign directly.' },
        500
      );
    }

    if (!wantsJson) {
      return redirectSubmitted();
    }

    return json(
      {
        ok: true,
        demo: false,
        message: "Thank you for stepping up! Your message has been sent to the campaign team.",
      },
      200
    );
  } catch (err) {
    console.error('POST /api/volunteer error:', err);
    return json(
      { error: 'Unable to send your signup right now. Please try again in a moment.' },
      500
    );
  }
}
