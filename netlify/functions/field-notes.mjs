import { getStore } from '@netlify/blobs';
import { pipeline, ready, productionEnvironment } from '../lib/pipeline.mjs';
export const config = { schedule: '*/15 * * * *' };
export async function run(store, env, send) {
  if (!ready(env)) return;
  const pipe = pipeline(store, env.PIPELINE_SECRET);
  const { blobs } = await store.list();
  let failed = 0;
  for (let i = 0; i < blobs.length; i += 8) {
    const group = blobs.slice(i, i + 8);
    const entries = await Promise.all(group.map(({ key }) => store.get(key, { type: 'json' })));
    for (const [j, d] of entries.entries()) {
      if (d?.flow?.due == null || d.flow.due > Date.now()) continue;
      try {
        await pipe.deliver(group[j].key, send);
      } catch {
        failed++;
      }
    }
  }
  if (failed) console.warn('Field notes delivery attempts unconfirmed', failed);
}
export default async (_req, context) => {
  const env = productionEnvironment(process.env, context);
  if (!env || !ready(env)) return;
  await run(getStore({ name: 'sales-v1', consistency: 'strong' }), env, async (email, mail, key) => {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(4500),
      headers: {
        Authorization: 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      },
      body: JSON.stringify({
        ...mail,
        from: 'SellTru <audits@selltru.com>',
        reply_to: 'contact@selltru.com',
        to: [email],
      }),
    });
    if (!r.ok || !(await r.json()).id) throw new Error('Unconfirmed delivery');
  });
};
