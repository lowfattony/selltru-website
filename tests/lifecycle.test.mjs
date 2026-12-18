import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { handle } from '../netlify/functions/lifecycle.mjs';
import { run } from '../netlify/functions/field-notes.mjs';
import { pipeline, ready, productionEnvironment } from '../netlify/lib/pipeline.mjs';
import { tracks, message } from '../netlify/lib/sequence.mjs';
const day = 86400000;
const env = { CONTEXT: 'production', FIELD_NOTES_LIVE: 'yes' };
for (const k of [
  'PIPELINE_SECRET',
  'FORMSPREE_HOOK_KEY',
  'PIPELINE_ADMIN',
  'CALENDLY_SIGNING_KEY',
  'RESEND_WEBHOOK_SECRET',
  'RESEND_API_KEY',
])
  env[k] = k.repeat(4);
const lead = { email: 'owner@example.com', priority: 'Expand to Walmart', field_notes: 'notes-v1' };
function setup(start = Date.now() - 3000) {
  const db = new Map();
  let t = start;
  const store = {
    list: async () => ({ blobs: Array.from(db.keys(), (key) => ({ key })) }),
    get: async (k) => structuredClone(db.get(k)?.data),
    getWithMetadata: async (k) => structuredClone(db.get(k)),
    setJSON: async (k, data, opts) => {
      const tag = db.get(k)?.etag;
      if (opts.onlyIfNew ? !!tag : opts.onlyIfMatch !== tag) return { modified: false };
      db.set(k, { etag: (tag || 0) + 1, data: structuredClone(data) });
      return { modified: true };
    },
  };
  const pipe = pipeline(store, env.PIPELINE_SECRET, () => t);
  const id = pipe.keyFor(lead.email);
  const sent = [];
  const send = async (...args) => {
    sent.push(args);
  };
  const request = (q, data, headers = {}) =>
    handle(
      new Request(
        'https://selltru.com/.netlify/functions/lifecycle?' + q,
        data ? { method: 'POST', body: JSON.stringify(data), headers } : {},
      ),
      store,
      env,
      () => t,
    );
  return { pipe, id, sent, store, send, request, advance: (n) => (t += day * n) };
}
test('Formspree requires secret, ignores partials and stores non-opt-ins without enrolling', async () => {
  const { request, store, id } = setup();
  assert.equal((await request('form=no', lead)).status, 403);
  const post = (data) => request('form=' + env.FORMSPREE_HOOK_KEY, { submission: { data } });
  await post({ ...lead, lead_stage: 'partial' });
  assert.equal(await store.get(id), undefined);
  await post({ email: lead.email });
  assert.equal((await store.get(id)).flow, undefined);
  await post(lead);
  assert.equal((await store.get(id)).flow.track, 'walmart');
  assert.equal((await request('team', { action: 'report' })).status, 403);
});
test('sending disabled without all production gates', async () => {
  const { store, pipe, send, sent } = setup();
  await pipe.receive(lead);
  for (const k of Object.keys(env)) {
    const off = { ...env, [k]: '' };
    assert.equal(ready(off), false);
    await run(store, off, send);
  }
  assert.equal(sent.length, 0);
  await run(store, env, send);
  assert.equal(sent.length, 1);
});
test('duplicate contacts and concurrent workers send once, link scanners never confirm, exact three notes', async () => {
  const { pipe, id, sent, send, advance, request } = setup();
  await Promise.all([pipe.receive(lead), pipe.receive({ ...lead, email: lead.email.toUpperCase() })]);
  const tick = () => pipe.deliver(id, send);
  await Promise.all([tick(), tick()]);
  assert.equal(sent.length, 1);
  const q = 'confirm=' + id + '.' + pipe.sign('confirm:' + id);
  await request(q);
  advance(2);
  await tick();
  assert.equal(sent.length, 1);
  await request(q, {});
  await request(q, {});
  await tick();
  assert.equal(sent.length, 1);
  for (const n of [1, 3, 6]) {
    advance(n);
    await tick();
  }
  await pipe.receive(lead);
  advance(10);
  await tick();
  assert.deepEqual(
    sent.slice(1).map((s) => s[1].subject),
    tracks.walmart.map((row) => row[0]),
  );
  assert.equal(new Set(sent.map((s) => s[2])).size, 4);
});
test('unsubscribe survives new inquiries, tampered links do nothing', async () => {
  const { pipe, id, send, sent, request, store } = setup();
  await pipe.receive(lead);
  const q = 'stop=' + id + '.' + pipe.sign('stop:' + id);
  assert.equal((await request(q + 'x', {})).status, 403);
  await request(q);
  assert.ok(!(await store.get(id)).blocked);
  await request(q, {});
  await pipe.receive(lead);
  await pipe.deliver(id, send);
  assert.equal(sent.length, 0);
});
test('only verified Calendly events stop notes, bookings before form intake also stop notes', async () => {
  const { pipe, id, request, store } = setup();
  const data = { event: 'invitee.created', payload: { email: lead.email } };
  const post = (t) =>
    request('calendly', data, {
      'calendly-webhook-signature':
        't=' +
        t +
        ',v1=' +
        createHmac('sha256', env.CALENDLY_SIGNING_KEY)
          .update(t + '.' + JSON.stringify(data))
          .digest('hex'),
    });
  assert.equal((await post(42)).status, 403);
  const now = Math.floor(Date.now() / 1000);
  await pipe.receive(lead);
  await post(now);
  assert.equal((await store.get(id)).flow, null);
  await pipe.receive(lead);
  assert.equal((await store.get(id)).stage, 'booked');
  await pipe.setStage(lead.email, 'won', 4500);
  await post(now);
  assert.equal((await store.get(id)).mrr, 4500);
});
test('Resend complaint stops outreach, team report requires token', async () => {
  const { pipe, request } = setup();
  await pipe.receive(lead);
  const data = { type: 'email.complained', data: { to: [lead.email] } };
  const t = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', Buffer.from(env.RESEND_WEBHOOK_SECRET, 'base64'))
    .update('abc.' + t + '.' + JSON.stringify(data))
    .digest('base64');
  assert.equal((await request('feedback', data)).status, 403);
  await request('feedback', data, {
    'svix-id': 'abc',
    'svix-timestamp': String(t),
    'svix-signature': 'v1,' + signature,
  });
  const r = await request('team', { action: 'report' }, { authorization: 'Bearer ' + env.PIPELINE_ADMIN });
  assert.equal((await r.json())[0].blocked, true);
});
test('transient failures reuse provider idempotency keys and expire before 24 hours', async () => {
  const { pipe, advance, id, store } = setup();
  await pipe.receive(lead);
  const seen = [];
  const tick = () =>
    pipe.deliver(id, async (a, b, key) => {
      seen.push(key);
      throw new Error();
    });
  await assert.rejects(tick());
  advance(0.1);
  await assert.rejects(tick());
  advance(1);
  await tick();
  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1]);
  assert.equal((await store.get(id)).flow.paused, true);
});
test('all tracks have three distinct notes, unsubscribe, attribution and no private address', () => {
  for (const [name, rows] of Object.entries(tracks)) {
    assert.equal(rows.length, 3);
    for (let n = 1; n <= 3; n++) {
      const mail = message(name, n, 'test', () => 'sig');
      assert.ok(mail.text.includes('utm_campaign=' + name) && mail.html.includes('Unsubscribe'));
      assert.ok(!mail.text.includes(lead.email));
    }
  }
});

const teamHeaders = { authorization: 'Bearer ' + env.PIPELINE_ADMIN };
test('production requires an authoritative published functions context, including when env.CONTEXT is absent', () => {
  const { CONTEXT, ...secrets } = env;
  const prod = { deploy: { context: 'production', published: true } };
  assert.ok(ready(productionEnvironment(secrets, prod)));
  assert.equal(productionEnvironment(env, undefined), null);
  assert.equal(productionEnvironment(env, { deploy: { context: 'production', published: false } }), null);
  assert.equal(productionEnvironment(env, { deploy: { context: 'deploy-preview', published: true } }), null);
  assert.equal(productionEnvironment({ ...env, CONTEXT: 'branch-deploy' }, prod), null);
  assert.equal(productionEnvironment({ ...env, PIPELINE_SECRET: 'sample' }, prod), null);
  const limited = productionEnvironment({ ...env, PIPELINE_ADMIN: 'sample' }, prod);
  assert.equal(limited.PIPELINE_ADMIN, undefined);
  assert.equal(ready(limited), false);
});
test('one versioned record follows a brand from proposal through review, renewal and churn', async () => {
  const start = Date.UTC(2028, 0, 31, 12);
  const { request, pipe, id, store, advance } = setup(start);
  await pipe.receive(lead);
  const save = async (version, patch) => {
    const r = await request('team', { action: 'save', email: lead.email, version, patch }, teamHeaders);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('Cache-Control'), 'no-store');
    return r.json();
  };
  const proposal = await save(1, {
    stage: 'proposal',
    proposal: 6800,
    followUp: '2028-02-05',
    owner: '  Morgan ',
    company: 'Example Brand',
    marketplace: 'Both',
    priority: 'New launch',
  });
  assert.equal(proposal.owner, 'Morgan');
  assert.equal(proposal.mrr, 0);
  assert.equal(proposal.flow, null);
  assert.equal(proposal.source, 'Account review');
  assert.equal(proposal.proposal, 6800);
  const won = await save(proposal.version, {
    stage: 'won',
    mrr: 5000,
    renewalDate: '2028-12-31',
    onboarding: ['access', 'kickoff'],
  });
  assert.equal(won.reviewDate, '2028-02-29');
  assert.equal(won.nextAction, 'Schedule kickoff');
  advance(29);
  const done = await save(won.version, {
    completeReview: true,
    reviewNotes: 'Replenish SKU A before scaling.',
    onboarding: ['access', 'kickoff', 'baseline', 'plan'],
  });
  assert.equal(done.reviewDate, '2028-03-29');
  assert.equal(done.reviewNotes, '');
  assert.equal(done.reviewHistory[0].notes, 'Replenish SKU A before scaling.');
  assert.equal(done.onboarding.length, 4);
  assert.equal(done.renewalDate, '2028-12-31');
  advance(300);
  const end = await save(done.version, { stage: 'churned' });
  assert.equal(end.mrr, 0);
  assert.deepEqual(
    end.history.map((row) => row.stage),
    ['new', 'proposal', 'won', 'churned'],
  );
  assert.equal(end.history[2].mrr, 5000);
  await pipe.setStage(lead.email, 'booked');
  assert.equal((await store.get(id)).stage, 'churned');
});
test('team edits reject malformed data, consent manipulation and obsolete revisions', async () => {
  const { request, store, id } = setup();
  const first = { action: 'save', email: lead.email, version: 0, patch: { company: 'One' } };
  assert.equal((await request('team', first)).status, 403);
  for (const patch of [
    { stage: 'won', mrr: 0 },
    { completeReview: true, reviewNotes: 'test' },
    { stage: 'churned' },
    { followUp: '2026-02-29' },
    { renewalDate: '2026-01-01T01:02:03Z' },
    { onboarding: ['billing'] },
    { owner: 'x'.repeat(121) },
    { nextAction: 'hey\rthere' },
    { proposal: 2.4 },
    { proposal: 100000000 },
    { blocked: false },
    { flow: {} },
    { history: [] },
    { version: 22 },
    { source: 'Calendly' },
    {},
  ]) {
    const result = await request('team', { ...first, patch }, teamHeaders);
    assert.equal(result.status, 400, JSON.stringify(patch));
    assert.ok((await result.json()).error);
  }
  const saved = await request('team', first, teamHeaders);
  assert.equal(saved.status, 200);
  const collision = await request('team', { ...first, patch: { company: 'Two' } }, teamHeaders);
  assert.equal(collision.status, 409);
  assert.equal((await store.get(id)).company, 'One');
});
test('concurrent versioned saves do not silently overwrite each other', async () => {
  const { pipe, store, id } = setup();
  await pipe.receive(lead);
  const saved = await Promise.allSettled(
    ['Morgan', 'Taylor'].map((owner) => pipe.save(lead.email, 1, { owner })),
  );
  assert.deepEqual(saved.map((s) => s.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(saved.find((s) => s.status === 'rejected').reason.status, 409);
  assert.equal((await store.get(id)).version, 2);
});
test('manual suppression persists even before team intake and after future inquiry', async () => {
  const { pipe, request, id, store } = setup();
  await request('team', { action: 'stop', email: lead.email }, teamHeaders);
  const saved = await pipe.save(lead.email, 0, { company: 'Example' });
  assert.equal(saved.blocked, true);
  await pipe.receive(lead);
  const row = await store.get(id);
  assert.equal(row.blocked, true);
  assert.equal(row.flow, null);
});
test('returning a past contact to new does not silently re-enroll', async () => {
  const { pipe, id, store } = setup();
  await pipe.receive(lead);
  const reply = await pipe.setStage(lead.email, 'contacted');
  await pipe.save(lead.email, reply.version, { stage: 'new' });
  await pipe.receive(lead);
  assert.equal((await store.get(id)).flow, null);
});

for (const order of ['booking first', 'form first', 'simultaneous']) {
  test('booking stays booked and retains inquiry details with ' + order, async () => {
    const { pipe, id, store, send, sent } = setup();
    const intake = () => pipe.receive({
      ...lead, company: 'Sample brand', adspend: '50k-plus', source: 'Strategy review',
      utm_source: 'newsletter', utm_campaign: 'spring',
    });
    const book = () => pipe.setStage(lead.email, 'booked');
    if (order === 'booking first') { await book(); await intake(); }
    if (order === 'form first') { await intake(); await book(); }
    if (order === 'simultaneous') await Promise.all([book(), intake()]);
    const row = await store.get(id);
    assert.equal(row.stage, 'booked');
    assert.equal(row.inquirySource || row.source, 'Strategy review');
    assert.equal(row.channel, 'newsletter');
    assert.equal(row.campaign, 'spring');
    assert.equal(row.company, 'Sample brand');
    assert.equal(row.adspend, '50k-plus');
    assert.equal(row.flow, null);
    const saved = await pipe.save(lead.email, row.version, {company: 'Corrected name'});
    await intake();
    await pipe.deliver(id, send);
    assert.equal(sent.length, 0);
    assert.deepEqual(await store.get(id), saved);
  });
}

test('signed cancellation flags a review without losing team edits or restarting email', async () => {
  const { pipe, id, store, request } = setup();
  const payload = { email: lead.email, uri: 'https://api.calendly.com/scheduled_events/A/invitees/one' };
  const data = { event: 'invitee.canceled', payload };
  const t = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', env.CALENDLY_SIGNING_KEY)
    .update(t + '.' + JSON.stringify(data)).digest('hex');
  const cancel = () => request('calendly', data, { 'calendly-webhook-signature': 't=' + t + ',v1=' + signature });
  await pipe.receive(lead);
  const booked = await pipe.meeting('invitee.created', payload);
  await pipe.save(lead.email, booked.version, { owner: 'Andy', nextAction: 'Discuss margins' });
  assert.equal((await request('calendly', data)).status, 403);
  assert.equal((await cancel()).status, 200);
  const row = await store.get(id);
  assert.equal(row.stage, 'contacted');
  assert.ok(row.cancellationReview);
  assert.equal(row.flow, null);
  assert.equal(row.owner, 'Andy');
  assert.equal(row.nextAction, 'Discuss margins');
  assert.equal(JSON.stringify(row).includes(payload.uri), false);
  await pipe.save(lead.email, row.version, { resolveCancellation: true });
  await cancel();
  await pipe.meeting('invitee.created', payload);
  assert.equal((await store.get(id)).cancellationReview, 0);
  assert.equal((await store.get(id)).stage, 'contacted');
});

test('replacement meetings survive rescheduling, out-of-order events and late cancellation after signing', async () => {
  const { pipe, id, store } = setup();
  const first = { email: lead.email, uri: 'one' };
  const second = { email: lead.email, uri: 'two' };
  await pipe.meeting('invitee.canceled', first);
  await pipe.meeting('invitee.created', first);
  assert.equal((await store.get(id)).stage, 'contacted');
  await pipe.meeting('invitee.created', second);
  await pipe.meeting('invitee.canceled', { ...second, rescheduled: true });
  assert.equal((await store.get(id)).cancellationReview, 0);
  await pipe.meeting('invitee.created', { ...first, uri: 'three' });
  await pipe.meeting('invitee.created', { ...first, uri: 'four' });
  await pipe.meeting('invitee.canceled', { ...first, uri: 'three' });
  assert.equal((await store.get(id)).stage, 'booked');
  await pipe.setStage(lead.email, 'won', 5000);
  await pipe.meeting('invitee.canceled', { ...first, uri: 'four' });
  assert.equal((await store.get(id)).mrr, 5000);
});
