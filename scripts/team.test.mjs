// Run with node --test scripts/team.test.mjs after stopping the demo server.
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { request } from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const demo = 'http://127.0.0.1:4242';
const headers = { 'Content-Type': 'application/json', 'X-Team-Access': 'demo', Origin: demo };
function post(data, custom = {}, url = demo) {
  return new Promise((resolve, reject) => {
    const req = request(url + '/accounts', { method: 'POST', headers: { ...headers, ...custom } }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, body, cache: res.headers['cache-control'] }));
    });
    req.once('error', reject);
    req.end(JSON.stringify(data));
  });
}
test(
  'isolated demo enforces loopback and CSRF, simulates a client review and rejects stale edits',
  { timeout: 10000 },
  async (t) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL('./team.mjs', import.meta.url)), 'demo'], {
      env: { ...process.env, PIPELINE_ADMIN: 'unused-demo-token' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    t.after(() => child.kill());
    const startup = await Promise.race([
      once(child.stdout, 'data').then(([b]) => String(b)),
      once(child, 'exit').then(() => ''),
    ]);
    assert.ok(startup.startsWith('Open ' + demo + ' '), 'Check whether the demo server is already running.');
    const report = { action: 'report' };
    const initial = await post(report);
    assert.equal(initial.status, 200);
    assert.equal(initial.cache, 'no-store');
    assert.ok(!initial.body.includes('unused-demo-token'));
    assert.equal((await post(report, { Host: 'invalid.example' })).status, 403);
    assert.equal((await post(report, { Origin: 'https://invalid.example' })).status, 403);
    assert.equal((await post(report, { 'X-Team-Access': 'wrong' })).status, 401);
    const email = 'demo@example.com';
    const save = {
      action: 'save',
      email,
      version: 0,
      patch: { company: 'Example', stage: 'proposal', proposal: 6000 },
    };
    const first = await post(save);
    assert.equal(first.status, 200);
    assert.equal((await post(save)).status, 409);
    const update = await post({
      ...save,
      version: JSON.parse(first.body).version,
      patch: { stage: 'won', mrr: 5400, reviewNotes: 'Review approved.', completeReview: true },
    });
    assert.equal(update.status, 200);
    const row = JSON.parse(update.body);
    assert.equal(row.mrr, 5400);
    assert.equal(row.reviewHistory[0].notes, 'Review approved.');
    assert.equal((await post({ action: 'stop', email })).status, 200);
    assert.ok(JSON.parse((await post(report)).body).find((r) => r.email === email).blocked);
  },
);

test(
  'local mode keeps imported and edited records on this device without enrolling them',
  {
    skip: process.platform === 'win32',
    timeout: 15000,
  },
  async (t) => {
    const home = await mkdtemp(join(tmpdir(), 'selltru-local-test-'));
    const csv = join(home, 'seed.csv');
    await writeFile(
      csv,
      'email,company,created_at,field_notes,lead_stage\nowner@example.com,Example,2024-03-12T10:00:00Z,notes-v1,complete\nincomplete@example.com,No,2024-03-02T00:00:00Z,notes-v1,partial\n',
      { mode: 0o600 },
    );
    let server;
    const local = 'http://127.0.0.1:4244';
    const shutdown = async () => {
      if (server?.exitCode === null && server.signalCode === null) {
        const exit = once(server, 'exit');
        server.kill();
        await exit;
      }
    };
    t.after(async () => {
      await shutdown();
      await rm(home, { recursive: true, force: true });
    });
    async function start() {
      server = spawn(
        process.execPath,
        [fileURLToPath(new URL('./team.mjs', import.meta.url)), 'local', '--import', csv],
        {
          env: { ...process.env, HOME: home, PIPELINE_ADMIN: '' },
          stdio: ['ignore', 'pipe', 'inherit'],
        },
      );
      let output = '';
      for await (const chunk of server.stdout) {
        output += chunk;
        const match = output.match(/session only .*: ([0-9a-f]{32})/);
        if (match) return { 'X-Team-Access': match[1], Origin: local };
      }
      throw new Error('Local server failed to start. Check that port 4244 is available.');
    }
    const token = await start();
    const report = { action: 'report' };
    assert.equal((await post(report, { Origin: local }, local)).status, 401);
    const initial = await post(report, token, local);
    const rows = JSON.parse(initial.body);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].created, Date.parse('2024-03-12T10:00:00Z'));
    assert.equal(rows[0].flow, undefined);
    assert.equal(rows[0].fieldNotesOpted, undefined);
    assert.equal(initial.cache, 'no-store');
    const edit = {
      action: 'save',
      email: rows[0].email,
      version: rows[0].version,
      patch: { owner: 'Jamie', stage: 'won', mrr: 5200 },
    };
    assert.equal((await post(edit, token, local)).status, 200);
    assert.equal((await post(edit, token, local)).status, 409);
    await shutdown();
    const dir = join(home, '.selltru');
    assert.equal((await stat(dir)).mode & 0o777, 0o700);
    const path = join(dir, 'accounts.sqlite');
    assert.equal((await stat(path)).mode & 0o777, 0o600);
    assert.ok(!(await readFile(path)).includes(token['X-Team-Access']));
    const fresh = await start();
    assert.equal((await post(report, token, local)).status, 401);
    const again = JSON.parse((await post(report, fresh, local)).body);
    assert.equal(again.length, 1);
    assert.equal(again[0].owner, 'Jamie');
    assert.equal(again[0].mrr, 5200);
    assert.equal(again[0].stage, 'won');
  },
);
