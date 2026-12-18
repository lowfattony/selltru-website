import { getStore } from '@netlify/blobs';
import { createHmac } from 'node:crypto';
import { equal, pipeline, signed, ready, productionEnvironment, InputError } from '../lib/pipeline.mjs';
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
};
const result = (status = 200) => new Response(null, { status, headers });
function screen(title, button) {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SellTru email preferences</title><style>body{margin:12vh auto;padding:24px;max-width:540px;background:#eff6ff;font:17px/1.5 system-ui;color:#081d42}b{font-size:24px;color:#064bd9}button{font:inherit;padding:12px 24px;border:none;border-radius:32px;background:#064bd9;color:white;cursor:pointer}</style><main><b>SellTru</b><h1>${title}</h1>${button ? '<form method="post"><button>' + button + '</button></form>' : '<a href="/">Return to SellTru</a>'}</main></html>`,
    { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } },
  );
}
function resendSigned(body, h, key) {
  const time = h.get('svix-timestamp'),
    id = h.get('svix-id');
  if (!key || !id || !/^\d+$/.test(time) || Math.abs(Date.now() - 1000 * time) > 300000) return false;
  const sig = createHmac('sha256', Buffer.from(key.replace(/^whsec_/, ''), 'base64'))
    .update(id + '.' + time + '.' + body)
    .digest('base64');
  return h
    .get('svix-signature')
    ?.split(' ')
    .some((s) => equal('v1,' + sig, s));
}
export async function handle(req, store, env, clock = Date.now) {
  const pipe = pipeline(store, env.PIPELINE_SECRET, clock);
  const q = new URL(req.url).searchParams;
  const post = req.method === 'POST';
  for (const kind of ['confirm', 'stop']) {
    if (!q.has(kind)) continue;
    const [id, sig] = q.get(kind).split('.');
    if (!/^[a-f0-9]{64}$/.test(id) || !equal(sig, pipe.sign(kind + ':' + id))) return result(403);
    if (!post)
      return kind === 'stop'
        ? screen('Stop SellTru field notes?', 'Unsubscribe')
        : screen('Receive three marketplace field notes in ten days?', 'Confirm my subscription');
    if (kind === 'stop') {
      await pipe.block(id);
      return screen('You’re unsubscribed from field notes.');
    }
    const saved = await pipe.confirm(id);
    return screen(
      saved
        ? 'Confirmed. Your first note is due tomorrow.'
        : 'This confirmation has expired or was already used.',
    );
  }
  if (!post) return result(405);
  const body = await req.text();
  if (body.length > 64000) return result(413);
  if (q.has('calendly')) {
    if (!signed(body, req.headers.get('calendly-webhook-signature'), env.CALENDLY_SIGNING_KEY))
      return result(403);
    const event = JSON.parse(body);
    if (event.event === 'invitee.created') await pipe.setStage(event.payload.email, 'booked');
  } else if (q.has('feedback')) {
    if (!resendSigned(body, req.headers, env.RESEND_WEBHOOK_SECRET)) return result(403);
    const event = JSON.parse(body);
    if (['email.bounced', 'email.complained', 'email.suppressed'].includes(event.type)) {
      for (const email of event.data.to) await pipe.block(pipe.keyFor(email));
    }
  } else if (q.has('team')) {
    if (!env.PIPELINE_ADMIN || !equal(req.headers.get('authorization'), 'Bearer ' + env.PIPELINE_ADMIN))
      return result(403);
    let command;
    try {
      command = JSON.parse(body);
    } catch {
      return result(400);
    }
    if (!command || typeof command !== 'object') return result(400);
    const { action, email, stage, mrr, version, patch } = command;
    if (action === 'report') {
      const rows = [];
      const { blobs } = await store.list();
      for (let i = 0; i < blobs.length; i += 10) {
        const batch = await Promise.all(
          blobs.slice(i, i + 10).map(({ key }) => store.get(key, { type: 'json' })),
        );
        rows.push(...batch.filter((d) => d?.email));
      }
      return Response.json(rows, { headers });
    }
    try {
      if (action === 'save') return Response.json(await pipe.save(email, version, patch), { headers });
      if (action === 'stop') await pipe.block(pipe.keyFor(email));
      else if (action === 'stage') await pipe.setStage(email, stage, mrr);
      else return result(400);
    } catch (error) {
      if (error instanceof InputError)
        return Response.json({ error: error.message }, { status: error.status, headers });
      throw error;
    }
  } else {
    if (!equal(q.get('form'), env.FORMSPREE_HOOK_KEY)) return result(403);
    const data = JSON.parse(body);
    const inquiry = data.submission?.data || data.data || data.submission || data;
    if (!ready(env)) delete inquiry.field_notes;
    await pipe.receive(inquiry);
  }
  return result();
}
export default async (req, context) => {
  const env = productionEnvironment(process.env, context);
  if (req.method === 'GET' && new URL(req.url).searchParams.has('enabled'))
    return Response.json(
      { enabled: Boolean(env && ready(env)) },
      { headers: { 'Cache-Control': 'public, max-age=120' } },
    );
  if (!env) return result(503);
  try {
    return await handle(req, getStore({ name: 'sales-v1', consistency: 'strong' }), env);
  } catch (e) {
    return result(e instanceof SyntaxError ? 400 : 500);
  }
};
