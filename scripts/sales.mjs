// Run locally. The report goes to stdout and must stay outside the public repository.
import { stages } from '../netlify/lib/pipeline.mjs';
const [action = 'report', email, stage, amount] = process.argv.slice(2);
const now = Date.now(),
  hour = 3600000;
const demo = [
  ['North Peak', 'new', 1, 'Growth plan', 'Switch agencies', '$50K–$100K'],
  ['Lake House', 'new', 28, 'AI audit', 'Listing improvements', '$10K–$50K'],
  ['Spruce Goods', 'proposal', 75, 'Account review', 'Expand to Walmart', '$50K–$100K'],
  ['Field Pantry', 'booked', 54, 'Growth plan', 'Improve ad profit', '$100K+'],
  ['Trail Market', 'won', 124, 'Growth plan', 'Expand to Walmart', '$10K–$50K', 6000],
  ['Paper Shell', 'contacted', 18, 'AI audit', 'Listing improvements', ''],
].map(([company, stage, hours, source, priority, adspend, mrr], i) => ({
  email: 'buyer' + i + '@example.com',
  company,
  stage,
  source,
  priority,
  adspend,
  mrr,
  created: now - hours * hour,
}));
let rows = demo;
if (action !== 'demo') {
  if (!process.env.PIPELINE_ADMIN) throw new Error('Load PIPELINE_ADMIN from your secret manager');
  if (!['report', 'stage', 'stop'].includes(action)) throw new Error('Expected report, stage, stop or demo');
  const response = await fetch('https://selltru.com/.netlify/functions/lifecycle?team', {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + process.env.PIPELINE_ADMIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, email, stage, mrr: Number(amount) }),
  });
  if (!response.ok) throw new Error('Sales request failed ' + response.status);
  if (action !== 'report') {
    console.log('Saved');
    process.exit(0);
  }
  rows = await response.json();
}
const usd = (n) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const won = (list) => list.filter((d) => d.stage === 'won');
const value = (list) => usd(won(list).reduce((a, b) => a + b.mrr, 0));
const urgent = (d) => !d.blocked && d.stage === 'new' && now - d.created > 24 * hour;
const next = (d) =>
  d.blocked
    ? 'Suppressed'
    : d.stage === 'new'
      ? urgent(d)
        ? 'Over 24h · Review now'
        : 'Assign a reply'
      : {
          contacted: 'Check for reply',
          booked: 'Prepare for call',
          proposal: 'Review proposal',
          won: 'Client onboarding',
          lost: 'Closed',
        }[d.stage];
const first = (d) => [d.source, d.inquirySource, d.channel, d.campaign].filter(Boolean).join(' / ');
const groups = Map.groupBy(rows, first);
const metrics = [
  ['New inquiries', rows.filter((d) => d.stage === 'new' && !d.blocked).length],
  ['Waiting over 24h', rows.filter(urgent).length],
  ['Open proposals', rows.filter((d) => d.stage === 'proposal').length],
  ['Signed monthly retainers', value(rows)],
];
console.log(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>SellTru · Sales review</title>
<style>*{box-sizing:border-box}body{background:#f1f6ff;margin:auto;max-width:1320px;padding:4vw;font:15px/1.5 system-ui;color:#0b2145}header{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;color:#0752cf;font-weight:650}h1{font-size:clamp(36px,4vw,58px);line-height:1.05;letter-spacing:-.05em;margin:35px 0 12px}h2{letter-spacing:-.04em;margin:36px 0 12px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px;margin:28px 0}article,div{background:white;border-radius:18px;padding:22px;border:1px solid #d9e5f7}article:last-child{background:#072554;color:white}b{display:block;font-size:34px;letter-spacing:-.04em}small{display:block;color:#415879;font-size:13px}div{overflow:auto;padding:4px 15px}table{width:100%;text-align:left;border-collapse:collapse}td,th{padding:16px 10px;min-width:115px}td{border-top:1px solid #e0eaf6}th{color:#385880;font-size:13px}em{color:#a33113;font-style:normal;font-weight:650}select{padding:10px;border-radius:10px;color:#10488d;margin-left:10px}span{color:#0646ba}p{color:#405677}</style>
<header>SellTru &nbsp; / &nbsp; Sales review <span>${action === 'demo' ? 'DEMO · Fictional data' : 'PRIVATE · Internal use only'} · ${new Date().toISOString().slice(0, 10)}</span></header>
<h1>Who needs a reply?</h1><p>Review the oldest inquiries first. Update each stage after a conversation. This is a snapshot.</p>
<section>${metrics.map(([label, n]) => '<article>' + label + '<b>' + n + '</b></article>').join('')}</section>
<label>Filter by stage<select onchange="document.querySelectorAll('[data-stage]').forEach(row=>row.hidden=this.value!==''&&row.dataset.stage!==this.value)"><option value="">All stages</option>${stages.map((s) => '<option>' + s + '</option>').join('')}</select></label>
<h2>Team queue</h2><div><table><thead><tr><th>Brand</th><th>Priority / spend</th><th>Stage</th><th>Next action</th><th>Field notes</th></tr></thead><tbody>
${rows
  .sort((a, b) => stages.indexOf(a.stage) - stages.indexOf(b.stage) || a.created - b.created)
  .map(
    (d) =>
      `<tr data-stage="${esc(d.stage)}"><td><strong>${esc(d.company || 'Unspecified')}</strong><small>${esc(d.email)}</small><small>${new Date(d.created).toISOString().slice(0, 10)}</small></td><td>${esc(d.priority || d.marketplace || 'Review account')}<small>${esc(d.adspend)}</small></td><td><span>${esc(d.stage)}</span></td><td>${urgent(d) ? '<em>' + next(d) + '</em>' : next(d)}</td><td>${d.blocked ? 'Stopped' : d.flow?.paused ? 'Delivery paused' : !d.flow ? 'Off' : !d.flow.confirmed ? 'Unconfirmed' : d.flow.due ? 'Scheduled' : 'Finished'}</td></tr>`,
  )
  .join('')}
</tbody></table></div><h2>Where signed revenue started</h2><div><table><thead><tr><th>First recorded source / campaign</th><th>Contacts</th><th>Won</th><th>Monthly fees</th></tr></thead><tbody>${[...groups].map(([s, l]) => '<tr><td>' + esc(s || 'Unknown') + '</td><td>' + l.length + '</td><td>' + won(l).length + '</td><td>' + value(l) + '</td></tr>').join('')}</tbody></table></div>
<p>Monthly fees reflect deals marked won. They exclude ad spend and do not represent cash collected.</p></html>`);
