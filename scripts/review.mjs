import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';

const file = (name) => new URL(name, import.meta.url);
const fields = ['sales', 'goods', 'fees', 'ads'];
const metrics = ['sales', 'ads', 'contribution', 'margin'];
const labels = ['Net sales', 'Ad spend', 'Contribution', 'Margin'];
const fmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const usd = (n) => fmt.format(n / 100);
const pct = (n) => (n === null ? 'N/A' : n.toFixed(1) + '%');
const delta = (now, was, formatter) => (now > was ? '+' : '') + formatter(now - was);
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const date = (v, options) =>
  new Date(v + 'T00:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    ...options,
  });
function check(ok, message) {
  if (!ok) throw new Error(message);
}
function text(v, key, max = 240) {
  check(
    typeof v === 'string' &&
      !!v.trim() &&
      v.length <= max &&
      !/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/.test(v),
    key + ' needs up to ' + max + ' readable characters',
  );
}
function day(s) {
  check(
    typeof s === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(s) &&
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
    'Use a valid date in YYYY-MM-DD',
  );
}
function range(rows, key, min, max) {
  check(
    Array.isArray(rows) && rows.length >= min && rows.length <= max,
    key + ' expects ' + min + ' to ' + max + ' entries',
  );
}
function cents(n) {
  check(
    Number.isFinite(n) &&
      n >= 0 &&
      n <= 999999999 &&
      Math.abs(Math.round(n * 100) / 100 - n) < 0.00000001,
    'Money inputs must be nonnegative USD, up to two decimals, below one billion',
  );
  return Math.round(n * 100);
}
function summary(rows) {
  const result = {};
  for (const field of fields) result[field] = rows.reduce((sum, row) => sum + cents(row?.[field]), 0);
  result.contribution = result.sales - result.goods - result.fees - result.ads;
  result.margin = result.sales ? (100 * result.contribution) / result.sales : null;
  return result;
}
export function calculate(d) {
  check(typeof d.sample === 'boolean', 'Explicitly set sample to true or false');
  text(d.brand, 'brand', 48);
  text(d.lead, 'lead', 50);
  text(d.overview, 'overview', 230);
  text(d.analysis, 'analysis', 345);
  text(d.inventoryCall, 'inventoryCall', 270);
  text(d.safeguard, 'safeguard', 245);
  text(d.sources, 'sources', 260);
  check(typeof d.month === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(d.month), 'Expected YYYY-MM');
  day(d.review);
  range(d.history, 'history', 0, 4);
  range(d.channels, 'channels', 1, 3);
  range(d.inventory, 'inventory', 1, 6);
  range(d.actions, 'actions', 1, 6);
  range(d.agenda, 'agenda', 1, 5);
  for (const c of d.channels) {
    text(c.name, 'channel', 42);
    text(c.decision, 'decision', 180);
  }
  check(
    new Set(d.channels.map((c) => c.name.trim().toLowerCase())).size === d.channels.length,
    'Duplicate channel',
  );
  for (const a of d.actions) {
    text(a.owner, 'owner', 48);
    text(a.task, 'task', 180);
    day(a.due);
  }
  for (const a of d.agenda) {
    text(a.topic, 'topic', 140);
    check(
      Number.isInteger(a.minutes) && a.minutes > 0 && a.minutes <= 120,
      'Agenda minutes must be 1–120',
    );
  }
  const stock = d.inventory.map((s) => {
    text(s.item, 'item', 65);
    check(
      Number.isSafeInteger(s.units) &&
        s.units >= 0 &&
        s.units <= 1e9 &&
        Number.isFinite(s.daily) &&
        s.daily >= 0 &&
        s.daily <= 1e8 &&
        Number.isInteger(s.nextDays) &&
        s.nextDays >= 0 &&
        s.nextDays <= 3650,
      'Invalid stock input',
    );
    const cover = s.daily ? s.units / s.daily : null;
    const gap = s.daily ? Math.max(0, s.nextDays - cover) : null;
    const shortage = s.daily ? Math.ceil(Math.max(0, s.daily * s.nextDays - s.units) - 1e-7) || 0 : null;
    return { ...s, cover, gap, shortage };
  });
  const current = summary(d.channels.map((c) => c.current)),
    previous = summary(d.channels.map((c) => c.previous));
  const proposed = d.channels.reduce((n, c) => n + cents(c.proposed), 0);
  const periods = [...d.history.map((h) => summary([h])), previous, current];
  const months = periods.map((_, i) => {
    const m = new Date(d.month + '-01T00:00:00Z');
    m.setUTCMonth(m.getUTCMonth() + i - periods.length + 1);
    return date(m.toISOString().slice(0, 10), {});
  });
  return { current, previous, proposed, stock, periods, months };
}
const logo =
  '<svg aria-hidden="true" width="31" height="30" viewBox="0 0 41 38"><path d="M0 34L5 21L14 17L8 34Z" fill="#75b4ff"/><path d="M11 34L19 13L29 8L19 34Z" fill="#317cff"/><path d="M22 34L33 4L41 1L30 34Z" fill="#084ce7"/></svg>SellTru';
const num = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
const days = (n) => (n === null ? 'N/A' : (n > 0 && n < 0.1 ? '<0.1' : num(n)) + ' d');
function chart(rows, months, key) {
  const values = rows.map((r) => r[key]);
  const span = Math.max(0, ...values) - Math.min(0, ...values) || 1;
  const base = (100 * Math.max(0, ...values)) / span;
  return `<div class="bars" role="img" aria-label="${labels[metrics.indexOf(key)]} by month. ${values.map((v, i) => months[i] + ' ' + (key === 'margin' ? pct(v) : usd(v))).join(', ')}">
 ${values.map((v, i) => `<div aria-hidden="true"><strong>${key === 'margin' ? pct(v) : usd(v)}</strong><div class="plot"><i style="--start:${base - (100 * Math.max(0, v)) / span}%;--length:${(100 * Math.abs(v)) / span}%"></i><b style="--base:${base}%"></b></div><span>${months[i]}</span></div>`).join('')}</div>`;
}
export function review(data) {
  const { current, previous, proposed, stock, periods, months } = calculate(data);
  const token = randomBytes(18).toString('base64');
  const css = readFileSync(file('./review.css'), 'utf8').replace(
    'FONT_DATA',
    readFileSync(file('../fonts/peptide/inter-tight-normal-400800.woff2')).toString('base64'),
  );
  const period = date(data.month + '-01', { month: 'long', year: 'numeric' });
  const header = (n) =>
    `<header><span class="word">${logo}</span><span>${esc(data.brand)} &nbsp; / &nbsp; ${period}</span><span class="num">0${n} &nbsp;/&nbsp; 03</span></header>`;
  const marker = data.sample ? 'Illustrative review · Fictional data' : 'Private client review';
  const footer = `<footer><span>${marker}</span><span>Account lead · ${esc(data.lead)}</span></footer>`;
  const metricCard = (k, i) => {
    const n = current[k],
      old = previous[k];
    const change =
      k === 'margin'
        ? n === null || old === null
          ? 'N/A'
          : delta(n, old, (v) => v.toFixed(1) + ' pp')
        : delta(n, old, usd);
    const formatted = k === 'margin' ? pct(n) : usd(n);
    return `<div><span>${labels[i]}</span><strong class="${formatted.length > 11 ? 'long' : formatted.length > 8 ? 'medium' : ''}">${formatted}</strong><small>${change}</small></div>`;
  };
  const marginRow = (title, c) =>
    `<tr><th scope="row">${esc(title)}</th><td>${usd(c.sales)}</td><td>${usd(c.goods)}</td><td>${usd(c.fees)}</td><td>${usd(c.ads)}</td><td>${usd(c.contribution)}</td><td>${pct(c.margin)}</td></tr>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${token}'; font-src data:; base-uri 'none'; form-action 'none'">
<title>Marketplace review · ${period} | SellTru</title>
<style>${css}</style>
</head>
<body>
<nav aria-label="Review sections"><a href="#performance">Performance</a><a href="#decisions">Decisions</a><a href="#meeting">Meeting</a><button id="print">Print / PDF</button></nav>
<main>
<section id="performance">
${header(1)}
<div class="eyebrow">${marker}</div>
<h1>${period} <em>in review</em></h1>
<p class="intro">${esc(data.overview)}</p>
<div class="metrics">${metrics.map(metricCard).join('')}</div>
<p class="note">Changes reflect the previous calendar month. Margin changes are in percentage points (pp).</p>
<div class="trend">
<div class="barhead"><h2>Monthly trend</h2><div class="switch" role="group" aria-label="Metric">${labels.map((l, i) => `<button aria-pressed="${i === 2}" aria-controls="trend-${i}">${l}</button>`).join('')}</div><span class="paper">Contribution after ads</span></div>
${metrics.map((key, i) => `<div id="trend-${i}" ${i === 2 ? '' : 'hidden'}>${chart(periods, months, key)}</div>`).join('')}
</div>
<h2>Where the margin came from</h2>
<div class="scroll" tabindex="0" role="region" aria-label="Monthly results by channel"><table><thead><tr><th>Channel</th><th>Net sales</th><th>Goods</th><th>Fees</th><th>Ads</th><th>Contribution</th><th>Margin</th></tr></thead><tbody>
${data.channels.map((c) => marginRow(c.name, summary([c.current]))).join('')}
</tbody><tfoot>${marginRow('Total', current)}${marginRow('Prior month', previous)}</tfoot></table></div>
<p class="note">Contribution = net sales less landed product costs, variable fees and ads. Margin divides contribution by net sales. Fixed overhead and agency retainers are excluded.</p>
<p class="reading">${esc(data.analysis)}</p>
${footer}
</section>
<section id="decisions">
${header(2)}
<div class="eyebrow">For approval · ${marker}</div>
<h2 class="title">Budget <em>&amp; inventory</em></h2>
<div class="budget"><div>Proposed monthly ad spend<strong>${usd(proposed)}</strong></div><span>${delta(proposed, current.ads, usd)} vs. ${months.at(-1)} spend</span></div>
${data.channels.map((c) => `<article><div><strong>${esc(c.name)}</strong><span>${usd(cents(c.current.ads))} → ${usd(cents(c.proposed))}</span></div><p>${esc(c.decision)}</p></article>`).join('')}
<div class="call"><b>When to pause</b>${esc(data.safeguard)}</div>
<h2>Stock before the next delivery</h2>
<div class="scroll" tabindex="0" role="region" aria-label="Inventory coverage"><table>
<thead><tr><th>Item</th><th>Units</th><th>Units/day</th><th>Cover</th><th>ETA</th><th>Units short</th></tr></thead><tbody>
${stock.map((s) => `<tr><th scope="row">${esc(s.item)}</th><td>${num(s.units)}</td><td>${num(s.daily)}</td><td>${esc(days(s.cover))}</td><td>${esc(days(s.nextDays))}</td><td class="${s.shortage ? 'warn' : ''}">${s.shortage === null ? 'N/A' : num(s.shortage)}</td></tr>`).join('')}
</tbody></table></div>
<p class="note">Cover assumes steady daily demand. ETA is days until new stock is sellable. A shortfall is estimated demand before replenishment less available units, rounded up. Zero sales pace gives no forecast.</p>
<div class="call"><b>Inventory decision</b>${esc(data.inventoryCall)}</div>
${footer}
</section>
<section id="meeting">
${header(3)}
<div class="eyebrow">${marker}</div>
<h2 class="title">Next <em>commitments</em></h2>
<p class="intro">${date(data.review, { day: 'numeric', year: 'numeric', month: 'long' })} &nbsp; · &nbsp; ${data.agenda.reduce((t, a) => t + a.minutes, 0)} minutes</p>
<h2>Review agenda</h2>
<ol>${data.agenda.map((a) => `<li><strong>${a.minutes} min</strong><span>${esc(a.topic)}</span></li>`).join('')}</ol>
<h2>Who owns the next step?</h2>
<p class="note screen">Mark actions during this review. Checks stay in this tab until reload. Print to keep a copy.</p>
<output id="progress" class="screen" aria-live="polite"></output>
${data.actions.map((a) => `<label><input type="checkbox" autocomplete="off"><span>${esc(a.task)}</span><strong>${esc(a.owner)}<small>${date(a.due, { day: 'numeric', year: 'numeric' })}</small></strong></label>`).join('')}
<div class="sources"><b>Data sources</b>${esc(data.sources)}</div>
${footer}
</section>
</main>
<script nonce="${token}">
 const buttons = [...document.querySelectorAll('.switch button')];
 for (const button of buttons) button.onclick = () => {
   for (const other of buttons){
     other.setAttribute('aria-pressed',String(other===button));
     document.getElementById(other.getAttribute('aria-controls')).hidden=other!==button;
   }
 };
 const checks = [...document.querySelectorAll('input')];
 const update=()=>document.getElementById('progress').textContent=checks.filter(c=>c.checked).length+' of '+checks.length+' complete';
 for(const check of checks)check.onchange=update;
 update();
 document.getElementById('print').onclick=()=>window.print();
</script>
</body>
</html>
`;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [source, target] = process.argv.slice(2);
  check(
    source && target && target.endsWith('.html'),
    'Run node scripts/review.mjs <private-input.json> <new-private-output.html>',
  );
  const root = realpathSync(file('../'));
  const outside = (p) => relative(root, p) === '..' || relative(root, p).startsWith('..' + sep);
  const input = realpathSync(source);
  check(
    input === realpathSync(file('./review.example.json')) || outside(input),
    'Keep private inputs outside this repository',
  );
  check(outside(realpathSync(dirname(resolve(target)))), 'Keep client outputs outside this repository');
  let data;
  try {
    data = JSON.parse(readFileSync(input, 'utf8'));
  } catch {
    throw new Error('Review input must be valid UTF-8 JSON');
  }
  writeFileSync(target, review(data), { flag: 'wx', mode: 0o600 });
}
