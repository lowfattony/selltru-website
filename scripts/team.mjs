// Run on a trusted workstation. Never proxy this loopback-only server.
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, lstat, mkdir, open, realpath } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';

const mode = process.argv[2];
const local = mode === 'local';
const seed = process.argv[4];
if (
  !['demo', 'live', 'local'].includes(mode) ||
  (process.argv.length !== 3 &&
    !(local && process.argv.length === 5 && process.argv[3] === '--import' && seed))
)
  throw new Error('Use node scripts/team.mjs demo, live, or local [--import file]');
const demo = mode === 'demo';
const upstream = 'https://selltru.com/.netlify/functions/lifecycle?team';
const admin = demo || local ? randomBytes(30).toString('hex') : process.env.PIPELINE_ADMIN;
if (!admin || admin.length < 32) throw new Error('Set PIPELINE_ADMIN in your private environment.');
const host = '127.0.0.1';
const port = demo ? 4242 : local ? 4244 : 4243;
const origin = 'http://' + host + ':' + port;
const access = demo ? 'demo' : randomBytes(16).toString('hex');
const files = new Map([
  ['/', ['team.shell', 'text/html; charset=utf-8']],
  ['/app.js', ['team-ui.js', 'text/javascript; charset=utf-8']],
  ['/app.css', ['team.css', 'text/css; charset=utf-8']],
  ['/tight.woff2', ['../fonts/peptide/inter-tight-normal-400800.woff2', 'font/woff2']],
  ['/inter.woff2', ['../fonts/peptide/inter-normal-400700.woff2', 'font/woff2']],
]);
const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};

async function demoData() {
  // Exercise the real API rules in demo mode, using an isolated in-memory store.
  const { handle } = await import('../netlify/functions/lifecycle.mjs');
  const { pipeline } = await import('../netlify/lib/pipeline.mjs');
  const secret = randomBytes(32).toString('hex');
  const state = new Map();
  const store = {
    list: async () => ({ blobs: [...state.keys()].map((key) => ({ key })) }),
    get: async (key) => structuredClone(state.get(key)?.data),
    getWithMetadata: async (key) => structuredClone(state.get(key)),
    setJSON: async (key, data, options) => {
      const tag = state.get(key)?.etag;
      if (options.onlyIfNew ? !!tag : options.onlyIfMatch !== tag) return { modified: false };
      state.set(key, { etag: (tag || 0) + 1, data: structuredClone(data) });
      return { modified: true };
    },
  };
  const now = Date.now();
  const date = (days) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const fixtures = [
    [
      'Northline Goods',
      'proposal',
      'Revisit the scope with finance',
      -2,
      'Andrew',
      5800,
      'Growth plan',
      'Agency transition',
    ],
    [
      'Cedar & Bay',
      'won',
      'Approve the launch assortment',
      4,
      'Morgan',
      7500,
      'Walmart guide',
      'Walmart expansion',
    ],
    [
      'Vale Nutrition',
      'booked',
      'Prepare a SKU margin review',
      0,
      'Andrew',
      0,
      'Calendly',
      'Improve ad profit',
    ],
    ['Linden Home', 'new', '', -1, '', 0, 'AI audit', 'Amazon listing review'],
    ['Scout Supply', 'won', 'Review ad pacing', 1, 'Jamie', 5400, 'Growth plan', 'Improve ad profit'],
    [
      'Saltwater Labs',
      'contacted',
      'Confirm stock coverage',
      1,
      'Morgan',
      0,
      'AI audit',
      'Walmart expansion',
    ],
    [
      'Park Avenue Pet',
      'won',
      'Confirm access to Seller Central',
      0,
      'Jamie',
      6300,
      'Account review',
      'Agency transition',
    ],
    ['Outpost Kitchen', 'new', '', -2, '', 0, 'Account review', 'Improve ad profit'],
    [
      'Juniper & Ash',
      'proposal',
      'Agree on handoff timing',
      5,
      'Andrew',
      6500,
      'Growth plan',
      'Agency transition',
    ],
    ['Acorn Kids', 'won', 'Check branded spend', 6, 'Morgan', 5100, 'AI audit', 'Improve ad profit'],
    ['Bloom Workshop', 'lost', '', 2, 'Jamie', 0, 'Calendly', 'Listing review'],
    ['Springform', 'new', '', 0, '', 0, 'Growth plan', 'Walmart expansion'],
  ];
  for (const [i, [company, stage, nextAction, days, owner, amount, source, priority]] of fixtures.entries()) {
    const email = 'contact' + (i + 1) + '@example.com';
    const active = stage === 'won';
    const created = now - (stage === 'new' ? -days * 24 + 3 : active ? 1200 + i : 280 + i) * 3600000;
    const row = {
      company,
      email,
      created,
      updated: created,
      version: 1,
      stage,
      nextAction,
      owner,
      priority,
      source,
      marketplace: priority.includes('Walmart') ? 'Walmart' : 'Amazon',
      adspend: '$10K – $50K',
      followUp: nextAction ? date(days) : '',
      proposal: stage === 'proposal' ? amount : 0,
      mrr: active ? amount : 0,
      history: [{ stage: 'new', at: created, mrr: 0 }],
      reviewHistory: [],
      onboarding: [],
    };
    if (stage !== 'new') row.history.push({ stage, at: created + 86400000, mrr: row.mrr });
    if (active)
      Object.assign(row, {
        reviewDate: date(i === 1 ? 0 : i === 4 ? 4 : 20),
        renewalDate: date(i === 4 ? 17 : 86),
        onboarding: i === 6 ? ['kickoff'] : ['kickoff', 'access', 'baseline', 'plan'],
      });
    state.set(pipeline(store, secret).keyFor(email), { data: row, etag: 1 });
  }
  return (req) => handle(req, store, { PIPELINE_ADMIN: admin, PIPELINE_SECRET: secret });
}
async function privateStore() {
  // This is a workstation database, never a public static asset. Require a private
  // POSIX working directory. Keep SQLite journals and database at owner-only modes.
  if (typeof process.getuid !== 'function')
    throw new Error('Local mode needs macOS, Linux or WSL file permissions.');
  const { DatabaseSync } = await import('node:sqlite');
  const { handle } = await import('../netlify/functions/lifecycle.mjs');
  const { pipeline } = await import('../netlify/lib/pipeline.mjs');
  const home = await realpath(homedir());
  const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
  const dir = join(home, '.selltru');
  if (dir === root || dir.startsWith(root + sep))
    throw new Error('Private storage must be outside the website directory.');
  process.umask(0o077);
  try {
    await mkdir(dir, { mode: 0o700 });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  const folder = await lstat(dir);
  if (!folder.isDirectory() || folder.uid !== process.getuid() || (folder.mode & 0o777) !== 0o700)
    throw new Error('Private storage requires an owner-only ~/.selltru directory (0700).');
  const path = join(dir, 'accounts.sqlite');
  try {
    await (await open(path, 'wx', 0o600)).close();
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  const file = await lstat(path);
  if (!file.isFile() || file.nlink !== 1 || file.uid !== process.getuid() || (file.mode & 0o777) !== 0o600)
    throw new Error('Private database requires a single owner-only file (0600).');
  const db = new DatabaseSync(path);
  db.exec(
    'PRAGMA busy_timeout=3000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY; CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, etag INTEGER NOT NULL, record TEXT NOT NULL);',
  );
  const get = db.prepare('SELECT etag,record FROM accounts WHERE id=?');
  const list = db.prepare('SELECT id AS key FROM accounts');
  const add = db.prepare('INSERT INTO accounts (id,etag,record) VALUES (?,1,?) ON CONFLICT(id) DO NOTHING');
  const edit = db.prepare('UPDATE accounts SET etag=etag+1, record=? WHERE id=? AND etag=?');
  function read(key) {
    const row = get.get(key);
    return row ? { etag: row.etag, data: JSON.parse(row.record) } : null;
  }
  const store = {
    list: () => ({ blobs: list.all() }),
    get: (key) => read(key)?.data,
    getWithMetadata: read,
    setJSON(key, data, options) {
      const raw = JSON.stringify(data);
      const write = options.onlyIfNew ? add.run(key, raw) : edit.run(raw, key, options.onlyIfMatch);
      return { modified: write.changes === 1 };
    },
  };
  // This stable key is only a lookup namespace for identical local email addresses.
  // No signing, network, provider credentials, or subscription endpoints are exposed.
  const namespace = 'selltru-offline-index-v1';
  if (seed) {
    const { importRecords } = await import('./import.mjs');
    const rows = await importRecords(seed);
    const existing = pipeline(store, namespace);
    const now = Date.now();
    let added = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of rows) {
        const {
          email,
          company,
          priority,
          marketplace,
          adspend,
          revenue,
          source,
          utm_source,
          utm_campaign,
          created,
          lead_stage,
          submission_type,
          _gotcha,
        } = row;
        if (typeof email !== 'string' || !email.trim()) continue;
        let key;
        try {
          key = existing.keyFor(email);
        } catch {
          continue;
        }
        if (read(key)) continue; // Never replace, reopen, or re-enroll a saved contact.
        const stamp = Number.isSafeInteger(created) && created > 0 && created <= now ? created : now;
        if (
          await pipeline(store, namespace, () => stamp).receive({
            email,
            company,
            priority,
            marketplace,
            adspend,
            revenue,
            source,
            utm_source,
            utm_campaign,
            lead_stage,
            submission_type,
            _gotcha,
          })
        )
          added++;
      }
      db.exec('COMMIT');
      console.log('Imported ' + added + ' new accounts. Skipped ' + (rows.length - added) + ' rows.');
    } catch {
      db.exec('ROLLBACK');
      throw new Error('Import failed. No changes were saved.');
    }
  }
  return (req) => handle(req, store, { PIPELINE_ADMIN: admin, PIPELINE_SECRET: namespace });
}
let simulate;
let ready = false;
const server = createServer(async (req, res) => {
  const send = (status, value, type = 'application/json; charset=utf-8') => {
    res.writeHead(status, { ...headers, 'Content-Type': type });
    res.end(value);
  };
  const fail = (status) => send(status, '{}');
  if (!ready) return fail(503);
  try {
    if (req.headers.host !== host + ':' + port || (req.headers.origin && req.headers.origin !== origin))
      return fail(403);
    if (req.method === 'GET' && files.has(req.url)) {
      const [file, type] = files.get(req.url);
      const asset = await readFile(new URL(file, import.meta.url));
      return send(200, req.url === '/' ? asset.toString().replace('__MODE__', mode) : asset, type);
    }
    if (req.method !== 'POST' || req.url !== '/accounts') return fail(404);
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return fail(403);
    const input = Buffer.from(req.headers['x-team-access'] || '');
    const expected = Buffer.from(access);
    if (input.length !== expected.length || !timingSafeEqual(input, expected)) return fail(401);
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 16000) return fail(413);
    }
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return fail(400);
    }
    if (!['report', 'save', 'stop'].includes(data?.action) || (local && data.action === 'stop'))
      return fail(400);
    const request = new Request(simulate ? origin + '/accounts?team' : upstream, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: { Authorization: 'Bearer ' + admin, 'Content-Type': 'application/json' },
      body,
    });
    const response = await (simulate ? simulate(request) : fetch(request));
    if (response.status === 400 || response.status === 409)
      return send(response.status, JSON.stringify(await response.json().catch(() => ({}))));
    if (!response.ok) return fail(response.status === 503 ? 503 : 502);
    const result = data.action === 'stop' ? {} : await response.json();
    send(200, JSON.stringify(result));
  } catch {
    fail(502);
  }
});
server.listen(port, host, async () => {
  try {
    simulate = demo ? await demoData() : local ? await privateStore() : null;
    ready = true;
  } catch (err) {
    server.close();
    console.error('Could not start the accounts workspace.', err.message);
    process.exitCode = 1;
    return;
  }
  console.log('Open ' + origin + ' on this computer. Press Ctrl+C to close.');
  if (!demo)
    console.log('Private local unlock code for this session only (keep this terminal private): ' + access);
});
