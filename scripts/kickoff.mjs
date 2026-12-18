import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

export function kickoffBuilder() {
  const read = (path) => readFileSync(new URL(path, import.meta.url));
  const nonce = randomBytes(16).toString('base64');
  const css = read('./kickoff.css')
    .toString()
    .replace(
      'TIGHT_FONT',
      read('../fonts/peptide/inter-tight-normal-400800.woff2').toString(
        'base64',
      ),
    );
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; font-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="robots" content="noindex,nofollow">
<title>Client kickoff builder | SellTru</title>
<style>${css}</style>
</head>
<body>
<aside>
<h1>Client kickoff</h1>
<p>Draft locally. Changes disappear on reload. Only enter details approved for the client to see. Never include credentials.</p>
<form autocomplete="off">
<label>Brand<input name="company" maxlength="48" required></label>
<label>Marketplace<select name="marketplace"><option>Amazon</option><option>Walmart</option><option>Amazon + Walmart</option></select></label>
<label>Kickoff date<input type="date" name="start" required></label>
<label>Client approver · name &amp; contact<input name="client" maxlength="65" required></label>
<label>SellTru lead · name &amp; contact<input name="owner" maxlength="65" required></label>
<label>First decision<textarea name="priority" maxlength="140" required></textarea></label>
<label>Measure of success<textarea name="goal" maxlength="130" placeholder="Baseline, target and review period" required></textarea></label>
<label>Spending limits &amp; approvals<textarea name="limits" maxlength="120" required></textarea></label>
<label>First review · date &amp; time zone<input name="review" maxlength="65" required></label>
<fieldset><legend>Readiness</legend><p>Check verified items only. Add an owner and deadline for exceptions.</p><section id="tasks"></section></fieldset>
<label>Open actions<textarea name="actions" maxlength="150"></textarea></label>
<section class="buttons"><button type="submit">Save client HTML</button><button type="button" id="print">Print / PDF</button></section>
<button type="reset">Clear draft</button>
</form>
</aside>
<main></main>
<script nonce="${nonce}">(${runKickoff.toString()})();</script>
</body>
</html>
`;
}

function runKickoff() {
  const form = document.querySelector('form');
  const field = (name) => form.elements.namedItem(name);
  const book = document.querySelector('main');
  const groups = {
    'Account access': [
      [
        'Invite the SellTru lead',
        'Use a named user invitation. Confirm the email address together before sending.',
      ],
      [
        'Approve the minimum scope',
        'Start with reporting access. Reserve billing, banking and user administration for the brand.',
      ],
    ],
    Amazon: [
      [
        'Seller Central',
        'In User Permissions, grant access to agreed stores and business reports. Verify a report opens.',
      ],
      [
        'Amazon Ads',
        'Invite the team to the correct advertiser profile. Verify dates and currency in a campaign report.',
      ],
    ],
    Walmart: [
      [
        'Seller Center',
        'In User Management, invite an individual with the reporting role. Verify item and order reports.',
      ],
      [
        'Walmart Connect',
        'Grant access to the agreed advertiser in Ad Center. Confirm the team can view campaign performance.',
      ],
    ],
    'Business inputs': [
      [
        'Confirm the catalog',
        'Share priority SKUs, margin floors, promotions and inventory constraints through the agreed secure channel.',
      ],
      [
        'Set a review date',
        'Confirm who signs off on spend changes and schedule a review of the first recommendations.',
      ],
    ],
  };
  for (const [name, items] of Object.entries(groups)) {
    const group = document.createElement('section');
    group.dataset.group = name;
    group.innerHTML =
      '<b>' +
      name +
      '</b>' +
      items
        .map(
          ([title], i) =>
            `<label><input type="checkbox" name="${name + i}">${title}</label>`,
        )
        .join('');
    document.querySelector('#tasks').append(group);
  }
  const escape = (value) =>
    value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  const read = (name) => escape(field(name).value.trim()) || 'To confirm';
  const header = (n) =>
    `<header><strong><svg width="28" height="27" viewBox="0 0 41 38" aria-hidden="true"><path d="M0 34L5 21L14 17L8 34Z" fill="#75b4ff"/><path d="M11 34L19 13L29 8L19 34Z" fill="#317cff"/><path d="M22 34L33 4L41 1L30 34Z" fill="#084ce7"/></svg>SellTru</strong><small>${read('marketplace')}</small><small>0${n} / 02</small></header>`;
  function render() {
    const market = read('marketplace');
    let count = 0,
      done = 0,
      rows = '';
    for (const group of document.querySelectorAll('[data-group]')) {
      const name = group.dataset.group;
      group.hidden =
        (name === 'Amazon' || name === 'Walmart') && !market.includes(name);
      if (group.hidden) continue;
      rows += '<h3>' + name + '</h3>';
      groups[name].forEach(([title, description], i) => {
        const ok = field(name + i).checked;
        count++;
        if (ok) done++;
        rows += `<section class="row"><span class="box ${ok ? 'yes' : ''}" aria-label="${ok ? 'Verified' : 'Pending'}">${ok ? '✓' : ''}</span><p><b>${title}.</b> ${description}</p></section>`;
      });
    }
    const date =
      field('start').valueAsDate?.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }) || 'Date to confirm';
    book.innerHTML = `<article>
${header(1)}
<section class="hero"><small>Kickoff &nbsp; / &nbsp; ${date}</small><h2>${read('company')}</h2><p>${read('priority')}</p></section>
<section class="pair"><section><small>Client approver</small><p>${read('client')}</p></section><section><small>SellTru lead</small><p>${read('owner')}</p></section></section>
<h3>Success criteria</h3><p>${read('goal')}</p>
<h3>Spending limits &amp; approvals</h3><p>${read('limits')}</p>
<h4>The first 30 days</h4>
${[
  [
    'Days 1–3',
    'Client + SellTru',
    'Verify access together, agree on reporting dates and reconcile the sales baseline.',
  ],
  [
    'Days 4–10',
    'SellTru',
    'Use AI to flag spend shifts by SKU. Our team checks margin, stock and conversion before recommending a test.',
  ],
  [
    'Days 11–30',
    'Client + SellTru',
    'Approve a test in writing. Review results against the baseline and decide whether to expand, adjust or stop.',
  ],
]
  .map(
    ([when, who, what]) =>
      `<section class="step"><section><small>${when}</small><b>${who}</b></section><p>${what}</p></section>`,
  )
  .join('')}
<footer><small>First review</small><b>${read('review')}</b></footer>
</article>
<article>
${header(2)}
<h4>Launch checklist</h4>
<section class="status"><b>${read('company')}</b><small>${done} of ${count} verified</small></section>
<section class="bar">${'<i></i>'.repeat(done) + '<u></u>'.repeat(count - done)}</section>
<p class="warning">Keep passwords, recovery codes and API keys private. Use official invitations and enable two-step verification. Remove access when work ends.</p>
${rows}
<footer><small>Open actions</small><b>${read('actions')}</b></footer>
</article>`;
  }

  window.prefillKickoff = (data = {}) => {
    form.reset();
    for (const key of ['company', 'owner', 'priority']) {
      const input = field(key);
      input.value = String(data[key] ?? '').slice(0, input.maxLength);
    }
    const market = String(data.marketplace);
    field('marketplace').value = /walmart/i.test(market)
      ? /amazon/i.test(market)
        ? 'Amazon + Walmart'
        : 'Walmart'
      : 'Amazon';
    render();
  };
  form.oninput = render;
  form.onreset = () => {
    for (const input of form.querySelectorAll('[required]')) input.setCustomValidity('');
    queueMicrotask(render);
  };
  function valid() {
    for (const input of form.querySelectorAll('[required]')) {
      input.setCustomValidity(input.value.trim() ? '' : 'Enter a value');
    }
    return form.reportValidity();
  }
  form.addEventListener('input', (e) => e.target.setCustomValidity(''));
  document.querySelector('#print').onclick = () => {
    if (valid()) window.print();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!valid()) return;
    render();
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="robots" content="noindex,nofollow">
<title>Client kickoff | SellTru</title>
<style>${document.querySelector('style').textContent}</style>
</head>
<body class="client">
${book.outerHTML}
</body>
</html>
`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
    );
    a.download =
      'SellTru-Kickoff-' +
      field('company').value.replace(/[^A-Za-z0-9-]+/g, '-') +
      '.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  render();
}
