import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import handler, { product, extract } from '../netlify/functions/listing-audit.mjs';

const email = 'prospect@example.com';
const originalToken = process.env.RESEND_API_KEY;
const origin = 'https://selltru.com';
const url = 'https://www.amazon.com/dp/B012345678';
const walmart = 'https://www.walmart.com/ip/12345678';
const title = 'Trail Day Bottle';
const details = 'Holds 24 ounces. Insulated steel with a blue finish and leak resistant lid.';
const example = { quote: '24 ounces', issue: 'Size is buried', action: 'Add capacity to the title.' };
const originalKey = process.env.OPENAI_API_KEY;
const originalFetch = globalThis.fetch;
afterEach(() => {
  if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = originalKey;
  if (originalToken === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = originalToken;
  globalThis.fetch = originalFetch;
});

function post(data, site = origin) {
  return handler(
    new Request(origin + '/.netlify/functions/listing-audit', {
      method: 'POST',
      body: JSON.stringify({ email, ...data }),
      headers: { 'content-type': 'application/json', origin: site },
    }),
  );
}
const form = 'https://formspree.io/f/xlgakqbq';
function stub(reply, delivery = () => Response.json({ id: 'mock-response' }), save = () => Response.json({ ok: true })) {
  process.env.RESEND_API_KEY = 'mock-token';
  process.env.OPENAI_API_KEY = 'unit-test-only';
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (url === form) return save();
    if (url === 'https://api.resend.com/emails') return delivery();
    return reply(url, init);
  };
  return calls;
}
const model = (findings = [example]) =>
  Response.json({
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ findings }) }] }],
  });
const page = (html) => new Response(html, { headers: { 'content-type': 'text/html' } });

test('canonicalizes product URLs, discarding all tracking', () => {
  assert.equal(product('amazon.com/blue-bottle/dp/b012345678/ref=abc?tag=private').url, url);
  assert.equal(product('https://www.amazon.com/gp/product/B012345678').url, url);
  assert.equal(product('https://walmart.com/ip/Bottle/12345678?x=abc').url, walmart);
});
test('invalid hosts, nonproduct links and oversized requests never leave the server', async () => {
  const calls = stub(() => model());
  for (const value of [
    'https://example.org/dp/B012345678',
    'amazon.com',
    'walmart.com/ip/shirt',
    'https://user@amazon.com/dp/B012345678',
    'x'.repeat(25000),
  ]) {
    assert.equal((await post({ url: value })).status, 400);
  }
  assert.equal((await post({ url }, 'https://example.org')).status, 403);
  assert.equal((await post({ url, title, details: 'short' })).status, 400);
  assert.equal(calls.length, 0);
});
test('missing credentials produce no pretend report', async () => {
  delete process.env.OPENAI_API_KEY;
  assert.equal((await post({ url })).status, 503);
});
test('Amazon product page to structured review, without tracking or other page content', async () => {
  const calls = stub((target) =>
    target === url
      ? page(
          '<b id="productTitle">' +
            title +
            '</b><div id="feature-bullets"><li>' +
            details +
            '</li></div><div>Other products</div>',
        )
      : model(),
  );
  const res = await post({ url: url + '?tag=private' });
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { queued: true, store: 'Amazon' });
  assert.equal(calls[3].url, form);
  assert.equal(calls[3].init.method, 'POST');
  assert.equal(calls[3].init.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(calls[3].init.body), {
    email, source: 'Homepage AI listing audit', marketplace: 'Amazon', listing: url, product: title,
  });
  const mail = JSON.parse(calls[2].init.body);
  assert.deepEqual(mail.to, [email]);
  assert.deepEqual(mail.bcc, ['contact@selltru.com']);
  assert.ok(mail.text.includes(example.action));
  assert.ok(mail.html.includes('calendly.com/andrewd3/30min'));
  assert.ok(!mail.html.includes('tag=private'));
  assert.ok(!calls[1].init.body.includes(email));
  assert.equal(calls[0].init.headers.Authorization, undefined);
  assert.equal(calls[1].url, 'https://api.openai.com/v1/responses');
  const req = JSON.parse(calls[1].init.body);
  assert.equal(req.store, false);
  assert.deepEqual(JSON.parse(req.input), { store: 'Amazon', title, details });
});
test('Walmart follows same-item redirects and extracts product copy', async () => {
  const calls = stub((target) => {
    if (target === walmart) return Response.redirect('https://www.walmart.com/ip/Bottle/12345678');
    if (target.includes('walmart.com'))
      return page('<h1>' + title + '</h1><div data-testid="product-description">' + details + '</div>');
    return model();
  });
  const response = await post({ url: walmart });
  assert.equal((await response.json()).store, 'Walmart');
  assert.equal(calls.length, 5);
  assert.equal(JSON.parse(calls[4].init.body).marketplace, 'Walmart');
});
test('structured Product metadata works without storefront markup', () => {
  const data = { '@type': 'Product', name: title, description: details };
  assert.deepEqual(
    extract('<script type="application/ld+json">' + JSON.stringify(data) + '</script>', 'Walmart'),
    { title, details },
  );
});
test('blocked pages and unrelated redirects request the manual fallback', async () => {
  for (const response of [
    page('<h1>Robot check</h1>'),
    Response.redirect('https://example.org'),
    Response.redirect(walmart),
    new Response('', { status: 403 }),
  ]) {
    const calls = stub(() => response);
    assert.equal((await (await post({ url })).json()).code, 'blocked');
    assert.equal(calls.length, 1);
  }
});
test('manual copy skips store fetch and filters unsupported evidence', async () => {
  const calls = stub(() => model([example, { ...example, quote: 'imaginary' }]));
  const data = await (await post({ url, title, details })).json();
  assert.equal(data.queued, true);
  assert.equal(calls.length, 3);
  const mail = JSON.parse(calls[1].init.body);
  assert.ok(mail.html.includes('listing text you provided'));
  assert.ok(mail.html.includes(example.quote));
  assert.ok(!mail.html.includes('imaginary'));
});
test('provider errors and ungrounded output fail closed', async () => {
  for (const response of [
    model([]),
    model([{ ...example, quote: 'unavailable' }]),
    new Response('private error', { status: 429 }),
  ]) {
    stub(() => response);
    const res = await post({ url, title, details });
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { code: 'unavailable' });
  }
});

test('missing and malformed addresses never trigger external calls', async () => {
  const calls = stub(() => model());
  for (const value of [
    undefined,
    '',
    'not-an-email',
    'me@example.com,other@example.com',
    'mail@example.org\nBCC:someone@example.org',
  ]) {
    assert.equal((await post({ url, email: value })).status, 400);
  }
  assert.equal(calls.length, 0);
});
test('missing email key disables paid analysis', async () => {
  const calls = stub(() => model());
  delete process.env.RESEND_API_KEY;
  assert.equal((await post({ url })).status, 503);
  assert.equal(calls.length, 0);
});
test('provider rejection cannot release the audit or show success', async () => {
  for (const res of [new Response('private failure', { status: 429 }), Response.json({})]) {
    const calls = stub(
      () => model(),
      () => res,
    );
    const reply = await post({ url, title, details });
    assert.equal(reply.status, 502);
    assert.deepEqual(await reply.json(), { code: 'delivery' });
    assert.ok(!calls.some(call => call.url === form));
  }
});
test('untrusted markup and links are excluded from email', async () => {
  const calls = stub(() =>
    model([{ ...example, issue: '<script>alert(1)</script>', action: 'Check https://example.org now' }]),
  );
  await post({ url, title: '<img src=x>', details });
  const mail = JSON.parse(calls[1].init.body);
  assert.ok(
    !mail.html.includes('<script>') && !mail.html.includes('<img') && !mail.html.includes('example.org'),
  );
  assert.ok(mail.html.includes('&lt;script&gt;'));
});

test('Formspree failures keep the queued email and log no lead details', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  for (const save of [
    () => new Response('busy', { status: 429 }),
    () => Response.json({ ok: false }),
    () => Promise.reject(new Error(email)),
  ]) {
    const calls = stub(() => model(), undefined, save);
    const result = await post({ url, title, details });
    assert.equal(result.status, 202);
    assert.equal(calls.length, 3);
    assert.equal(calls[2].url, form);
  }
  assert.equal(warn.mock.callCount(), 3);
  for (const call of warn.mock.calls) assert.ok(!JSON.stringify(call.arguments).includes(email));
});

test('the optional field notes choice reaches Formspree only after audit delivery',async()=>{
  const calls=stub(()=>model());
  const result=await post({url,title,details,field_notes:'notes-v1',utm_campaign:'brand-pilot'});
  assert.equal(result.status,202);
  const body=JSON.parse(calls.find(call=>call.url===form).init.body);
  assert.equal(body.field_notes,'notes-v1');
  assert.equal(body.utm_campaign,'brand-pilot');
});

test('homepage mode exposes only capability and requires both provider keys', async()=>{
  const mode = (await import('../netlify/functions/listing-status.mjs')).default;
  delete process.env.RESEND_API_KEY;
  process.env.OPENAI_API_KEY='not-a-real-key';
  assert.deepEqual(await (await mode()).json(), {automated:false});
  process.env.RESEND_API_KEY='not-a-real-token';
  assert.deepEqual(await (await mode()).json(), {automated:true});
});
