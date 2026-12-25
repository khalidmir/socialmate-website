// POST /api/pay/ziina-session
// Creates a Ziina hosted payment (payment_intent) and returns its redirect_url.
// The API key stays server side (Pages secret ZIINA_API_KEY).
// Ziina docs: amount in fils (100 AED = 10000), minimum 2 AED, Bearer auth.
// Payer details go into the Ziina `message`, so every payment shows who paid
// and what for inside the Ziina app. No database: Ziina is the record.

const ZIINA_BASE = 'https://api-v2.ziina.com/api';
const MIN_AED = 2;
const MAX_AED = 50000;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const clean = (v, max) =>
  String(v || '').replace(/[^\x20-\x7e]/g, ' ').replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function allowedOrigin(origin) {
  if (!origin) return false;
  try {
    const h = new URL(origin).hostname;
    return h === 'socialmate.org' || h === 'www.socialmate.org' ||
      h.endsWith('.socialmate-1hq.pages.dev') || h === 'socialmate-1hq.pages.dev' ||
      h === 'localhost' || h === '127.0.0.1';
  } catch { return false; }
}

function makeRef() {
  const d = new Date();
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, '');
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(3)), b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `SM-${ymd}-${rnd}`;
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!allowedOrigin(request.headers.get('Origin'))) return json({ error: 'Forbidden' }, 403);
  if (!env.ZIINA_API_KEY) return json({ error: 'Online payment is not available right now. Please contact us.' }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid request' }, 400); }

  const name = clean(body.name, 80);
  const email = clean(body.email, 120).toLowerCase();
  const phone = clean(body.phone, 30);
  const purpose = clean(body.purpose, 120);
  const amount = Math.round(Number(body.amount) * 100) / 100;
  const test = body.test === true;

  if (name.length < 2) return json({ error: 'Please enter your full name.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
  if (purpose.length < 2) return json({ error: 'Please tell us what this payment is for.' }, 400);
  if (!Number.isFinite(amount) || amount < MIN_AED) return json({ error: `The minimum payment is AED ${MIN_AED}.` }, 400);
  if (amount > MAX_AED) return json({ error: `For payments above AED ${MAX_AED}, please contact us.` }, 400);

  const ref = makeRef();
  const origin = new URL(request.url).origin;
  // Ziina caps `message` at an undocumented short length (a ~70 char message was
  // rejected with MESSAGE_LENGTH_INVALID on 2026-12-25). Try the fullest version
  // first and fall back to shorter ones. The reference always leads, so the
  // Ziina app and ziina-verify can always find it. "TEST" marks test payments.
  const tag = test ? `${ref} TEST` : ref;
  const messages = [
    `${tag} ${purpose} | ${name} | ${email}${phone ? ' | ' + phone : ''}`,
    `${tag} ${purpose} | ${name}`,
    `${tag} ${name}`,
    tag,
  ];

  const base = {
    amount: Math.round(amount * 100),
    currency_code: 'AED',
    success_url: `${origin}/pay-success.html?ref=${ref}&pi={PAYMENT_INTENT_ID}`,
    cancel_url: `${origin}/pay.html?cancelled=1`,
    failure_url: `${origin}/pay-success.html?ref=${ref}&failed=1`,
    test,
    transaction_source: 'directApi',
  };

  let res, data;
  for (let i = 0; i < messages.length; i++) {
    try {
      res = await fetch(`${ZIINA_BASE}/payment_intent`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.ZIINA_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...base, message: messages[i] }),
      });
      data = await res.json().catch(() => ({}));
    } catch (e) {
      console.error('[ziina] create network error', e && e.message);
      return json({ error: 'Card payment is unavailable right now. Please try again shortly.' }, 503);
    }
    if (res.ok || !data || data.code !== 'MESSAGE_LENGTH_INVALID') {
      if (res.ok) console.log('[ziina] created with message tier', i, 'length', messages[i].length);
      break;
    }
  }

  // 503 not 502: Cloudflare replaces a Function's 502 body with its own page.
  if (!res.ok || !data || !data.redirect_url || !data.id) {
    console.error('[ziina] create failed', res.status, JSON.stringify(data).slice(0, 1000));
    return json({ error: 'Card payment is unavailable right now. Please try again shortly.' }, 503);
  }

  return json({ redirect_url: data.redirect_url, payment_intent_id: data.id, ref });
}
