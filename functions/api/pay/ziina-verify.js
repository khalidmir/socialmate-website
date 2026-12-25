// POST /api/pay/ziina-verify  { payment_intent_id }
// Asks Ziina for the real status of a payment. The return page never trusts the
// redirect alone. Returns only status, amount, our reference and the test flag.

const ZIINA_BASE = 'https://api-v2.ziina.com/api';

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!env.ZIINA_API_KEY) return json({ error: 'Not available' }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid request' }, 400); }
  const id = String(body.payment_intent_id || '');
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(id)) return json({ error: 'Invalid payment reference' }, 400);

  let res, data;
  try {
    res = await fetch(`${ZIINA_BASE}/payment_intent/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${env.ZIINA_API_KEY}` },
    });
    data = await res.json().catch(() => ({}));
  } catch (e) {
    return json({ error: 'Could not reach the payment provider. Please refresh in a moment.' }, 503);
  }
  if (res.status === 404) return json({ error: 'Payment not found' }, 404);
  if (!res.ok) {
    console.error('[ziina] verify failed', res.status, JSON.stringify(data).slice(0, 500));
    return json({ error: 'Could not check the payment right now. Please refresh in a moment.' }, 503);
  }

  const message = String(data.message || '');
  const refMatch = message.match(/^(SM-\d{6}-[0-9A-F]{6})/);
  const status = String(data.status || '').toLowerCase();
  return json({
    status,
    paid: status === 'completed',
    amount_aed: Number.isFinite(Number(data.amount)) ? Number(data.amount) / 100 : null,
    ref: refMatch ? refMatch[1] : null,
    test: data.test === true || /^SM-\d{6}-[0-9A-F]{6} TEST\b/.test(message),
  });
}
