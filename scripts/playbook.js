(() => {
  const closed = (d) => ['lost', 'churned'].includes(d.stage);
  const day = (offset = 0) => {
    const now = new Date();
    now.setDate(now.getDate() + offset);
    return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const cash = (n) => '$' + Number(n).toLocaleString('en-US');
  function movement(rows, now = Date.now()) {
    let leads = 0,
      offers = 0,
      wins = 0,
      change = 0;
    const recent = (t) => t > now - 30 * 86400000 && t <= now;
    for (const d of rows) {
      if (recent(d.created)) leads++;
      let prior,
        offered = false,
        won = false;
      for (const h of d.history || []) {
        if (recent(h.at)) {
          if (h.stage === 'proposal' && prior?.stage !== 'proposal') offered = true;
          if (h.stage === 'won' && prior?.stage !== 'won') won = true;
          change += (h.stage === 'won' ? +h.mrr || 0 : 0) - (prior?.stage === 'won' ? +prior.mrr || 0 : 0);
        }
        prior = h;
      }
      offers += Number(offered);
      wins += Number(won);
    }
    return { leads, offers, wins, change };
  }
  function renewal(d, today = day()) {
    if (d.stage !== 'won') return null;
    const delta = d.renewalDate ? (Date.parse(d.renewalDate) - Date.parse(today)) / 86400000 : null;
    const prep = delta === null ? '' : new Date(Date.parse(d.renewalDate) - 30 * 86400000).toISOString().slice(0, 10);
    const group = delta === null ? 'Missing date' : delta < 0 ? 'Past due' : delta <= 30 ? 'Next 30 days' : 'Later';
    const action = !d.owner ? 'Assign an owner'
      : delta === null ? 'Confirm contract dates'
      : delta < 0 ? 'Verify renewal outcome'
      : !d.reviewDate || d.reviewDate > d.renewalDate ? 'Set a review before renewal'
      : d.reviewDate < today ? 'Catch up on the overdue review'
      : delta === 0 ? 'Confirm terms today'
      : delta <= 30 ? 'Confirm next quarter’s scope'
      : 'Prepare renewal on ' + prep;
    return { delta, prep, group, action };
  }
  function dates(rows, today = day()) {
    return rows
      .flatMap((d) =>
        closed(d)
          ? []
          : [
              ['Follow-up', !d.blocked && d.followUp],
              ['Monthly review', d.stage === 'won' && d.reviewDate],
              ['Prepare renewal', renewal(d, today)?.prep],
              ['Renewal', d.stage === 'won' && d.renewalDate],
            ]
              .filter(([, date]) => /^\d{4}-\d\d-\d\d$/.test(date) && date >= today)
              .map(([name, date]) => ({ d, name, date })),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  async function calendar(events) {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SellTru//Desk//EN'];
    const enc = new TextEncoder();
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    for (const { d, name, date } of events) {
      const hash = await crypto.subtle.digest('SHA-256', enc.encode(d.email + '|' + name + '|' + date));
      const uid = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
      const brand = (d.company || 'SellTru').replace(/[\x00-\x1f\x7f]/g, ' ').replace(/[\\;,]/g, '\\$&');
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + uid + '@selltru.com',
        'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + date.replaceAll('-', ''),
        'CLASS:PRIVATE',
        'TRANSP:TRANSPARENT',
        'SUMMARY:' + name + ' • ' + brand,
        'END:VEVENT',
      );
    }
    lines.push('END:VCALENDAR', '');
    return lines
      .map((line) => {
        let n = 0,
          out = '';
        for (const c of line) {
          const size = enc.encode(c).length;
          if (n + size > 75) {
            out += '\r\n ';
            n = 1;
          }
          out += c;
          n += size;
        }
        return out;
      })
      .join('\r\n');
  }
  function topic(d) {
    const p = d.priority || '';
    if (/switch|transition|agenc/i.test(p))
      return [
        'Agency handoff',
        'Who owns the ad accounts, catalog permissions and campaign history today?',
        'an inventory of access, renewal dates and reporting responsibilities',
        'Which decisions are getting delayed between teams?',
      ];
    if (/walmart|expan/i.test(p) || (!p && /walmart/i.test(d.marketplace)))
      return [
        'Walmart launch',
        'Which three products could you replenish twice without putting Amazon availability at risk?',
        'a shortlist of launch items with fees, fulfillment and return costs',
        'What margin would make a second channel worth the added inventory?',
      ];
    if (/ad |ppc|profit|spend/i.test(p))
      return [
        'Ad allocation',
        'Which product gained ad spend last month without a corresponding lift in total contribution?',
        'a comparison of spend, total sales and margin by product',
        'How much inventory can support a budget increase?',
      ];
    return [
      'Listing performance',
      'Which product gets traffic but falls short of your conversion target?',
      'a review of search terms, offer visibility and conversion for one item',
      'What changed in price, stock or reviews when performance shifted?',
    ];
  }
  if (typeof window === 'undefined') {
    module.exports = { movement, dates, calendar, topic, renewal };
    return;
  }
  window.selltruRenewal = renewal;
  const el = (s) => document.querySelector(s);
  const node = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const button = (label, fn, cls) => {
    const b = node('button', label, cls);
    b.type = 'button';
    b.onclick = fn;
    return b;
  };
  let active;
  function dismiss(force = false) {
    if (!active) return;
    if (!force && active.dirty && !confirm('Close this workspace? Any unexported edits will be lost.'))
      return;
    active.close();
    active.remove();
    active = null;
  }
  function panel(title, wide = false) {
    const dialog = (active = node('dialog', undefined, 'pb' + (wide ? ' pb-wide' : '')));
    dialog.setAttribute('aria-label', title);
    dialog.oncancel = (e) => {
      e.preventDefault();
      dismiss();
    };
    const top = node('div', undefined, 'pb-top');
    top.append(
      node('strong', title),
      button('Close', () => dismiss()),
    );
    const body = node('div', undefined, 'pb-content');
    dialog.append(top, body);
    document.body.append(dialog);
    dialog.showModal();
    return body;
  }
  function briefing(rows) {
    const box = panel('Weekly briefing');
    const stats = movement(rows);
    const grid = node('div', undefined, 'pb-grid');
    for (const [label, n] of [
      ['New records', stats.leads],
      ['Proposed', stats.offers],
      ['Signed', stats.wins],
      ['Monthly fee change', cash(stats.change)],
    ]) {
      const item = node('div');
      item.append(node('strong', n), node('span', label));
      grid.append(item);
    }
    box.append(
      node('h3', 'Last 30 days'),
      grid,
      node(
        'p',
        'Counts use recorded stage changes, once per account per stage. Monthly fee change includes new, adjusted and ended retainers. Imported history can be incomplete.',
      ),
    );
    const list = (label, items, describe) => {
      box.append(node('h3', label + ' · ' + items.length));
      if (!items.length) box.append(node('p', 'Nothing due here.'));
      for (const d of items) {
        const row = node('div', undefined, 'pb-row');
        row.append(
          node('strong', d.company || 'Unnamed account'),
          node('span', describe(d)),
          node('small', d.owner || 'Assign an owner'),
        );
        box.append(row);
      }
    };
    const sales = rows.filter((d) => !closed(d) && !d.blocked && d.stage !== 'won');
    list(
      'Sales actions due or unscheduled',
      sales
        .filter((d) => !d.followUp || d.followUp <= day())
        .sort((a, b) => (a.followUp || 'z').localeCompare(b.followUp || 'z')),
      (d) =>
        [
          d.followUp || 'No date',
          d.nextAction || 'Set the next step',
          d.proposal ? cash(d.proposal) + '/mo proposed' : d.priority,
        ]
          .filter(Boolean)
          .join(' · '),
    );
    const clients = rows.filter((d) => d.stage === 'won');
    list(
      'Renewals within 30 days or overdue',
      clients
        .filter((d) => d.renewalDate && d.renewalDate <= day(30))
        .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate)),
      (d) => d.renewalDate + ' · ' + cash(d.mrr) + '/mo',
    );
    list(
      'Client reviews due within a week or missing',
      clients.filter((d) => !d.reviewDate || d.reviewDate <= day(7)),
      (d) => d.reviewDate || 'Set a review date',
    );
    const events = dates(rows);
    box.append(
      node('h3', 'Team calendar'),
      node(
        'p',
        'Includes company names, upcoming dates and a reminder 30 days before renewal. Import privately. This is a snapshot and sends no invitations.',
      ),
    );
    if (events.length && crypto.subtle)
      box.append(
        button(
          'Download ' + events.length + ' dates (.ics)',
          async () => {
            const a = node('a');
            a.download = 'SellTru-' + day() + '.ics';
            a.href = URL.createObjectURL(new Blob([await calendar(events)], { type: 'text/calendar' }));
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          },
          'primary',
        ),
      );
    else
      box.append(
        node('p', events.length ? 'Use a secure browser context for export.' : 'No upcoming dates.'),
      );
  }
  function prepare(d) {
    const box = panel('Call prep & follow-up');
    const [focus, q, exercise, second] = topic(d);
    box.append(
      node('h3', focus),
      node(
        'p',
        [d.company, d.marketplace, d.adspend && 'Ad spend ' + d.adspend, d.revenue && 'Revenue ' + d.revenue]
          .filter(Boolean)
          .join(' · '),
      ),
      node('strong', q),
      node('p', second),
      node(
        'p',
        'Before proposing a retainer, confirm margin after fees, the decision maker and the date they need a result.',
      ),
    );
    if (d.blocked || closed(d)) {
      box.append(node('strong', 'Outreach drafts are disabled for this account.'));
      return;
    }
    const brand = d.company || 'your team';
    const templates =
      d.stage === 'won'
        ? {
            Kickoff: [
              'First working session with ' + brand,
              'Could you bring the people responsible for inventory and advertising to kickoff? We’ll start with ' +
                exercise +
                '. We can then agree on one target, a baseline and who owns each next step. Please use account invitations for access and keep passwords out of email.',
            ],
            'Monthly review': [
              'One decision for our next review',
              'For the next review, I’d like to bring ' +
                exercise +
                '. ' +
                second +
                ' If priorities have changed, what should we address first?',
            ],
            Renewal: [
              'Planning the next quarter',
              'Before we discuss renewal, which result would make another quarter worthwhile for ' +
                brand +
                '? I’d like to compare the original baseline to current performance and agree on what to continue, change or stop.',
            ],
            Introduction: [
              'An introduction to another marketplace team',
              'Is there another brand operator you know who is working through similar marketplace decisions? If someone comes to mind and they’re open to a conversation, I’d appreciate an introduction.',
            ],
          }
        : {
            'Inquiry reply': [
              focus + ' for ' + brand,
              'Thanks for reaching out to SellTru. ' +
                q +
                ' A product link and a rough range are enough to start. Would a short working session on that item be useful?',
            ],
            'Meeting agenda': [
              'Our marketplace working session',
              'I’d like to use our time for ' +
                exercise +
                '. ' +
                q +
                ' If you have an example handy, we can work through it together and leave with one decision and an owner.',
            ],
            'Proposal follow-up': [
              'Scope and next steps for ' + brand,
              'Which part of the proposed scope still needs a decision on your side? If it helps, we can walk through the monthly fee against contribution after ad spend and fulfillment. Would it be useful to include someone from finance?',
            ],
          };
    const select = node('select');
    select.setAttribute('aria-label', 'Draft type');
    Object.keys(templates).forEach((k) => select.add(new Option(k, k)));
    select.value = { proposal: 'Proposal follow-up', booked: 'Meeting agenda' }[d.stage] || select.value;
    const area = node('textarea'),
      status = node('p');
    area.rows = 11;
    area.setAttribute('aria-label', 'Editable draft');
    status.role = 'status';
    const dialog = active;
    let current;
    function update() {
      if (dialog.dirty && !confirm('Replace your edited draft?')) {
        select.value = current;
        return;
      }
      current = select.value;
      const [subject, body] = templates[current];
      area.value = 'Subject: ' + subject + '\n\nHi,\n\n' + body + '\n\n' + (d.owner || 'The SellTru team');
      dialog.dirty = false;
      status.textContent =
        'Review the context and permission to contact before sending. Nothing is sent here.';
    }
    select.onchange = update;
    area.oninput = () => {
      dialog.dirty = true;
    };
    update();
    box.append(
      node('h3', 'Email draft'),
      select,
      area,
      button(
        'Copy draft',
        async () => {
          try {
            await navigator.clipboard.writeText(area.value);
            status.textContent = 'Copied to clipboard.';
          } catch {
            area.focus();
            area.select();
            status.textContent = 'Draft selected. Use your device’s Copy command.';
          }
        },
        'primary',
      ),
      status,
    );
  }
  const docs = {
    proposal: ['Proposal', 'prefillProposal'],
    kickoff: ['Kickoff', 'prefillKickoff'],
    review: ['Monthly review', 'prefillReview'],
  };
  function builder(kind, d) {
    const [title, method] = docs[kind];
    const box = panel(title, true),
      frame = node('iframe'),
      dialog = active;
    frame.title = title;
    if (d) frame.style.visibility = 'hidden';
    frame.onload = () => {
      if (active !== dialog) return;
      try {
        if (
          d &&
          frame.contentWindow[method]({
            company: d.company,
            priority: d.priority,
            owner: d.owner,
            marketplace: /^both$/i.test(d.marketplace) ? 'Amazon & Walmart' : d.marketplace,
            proposal: Number(d.proposal) || Number(d.mrr) || 0,
          }) === false
        )
          throw Error();
        frame.style.visibility = 'visible';
        dialog.dirty = true;
      } catch {
        box.replaceChildren(
          node('p', 'Could not load the account. Check the saved fields and reopen this document.'),
        );
      }
    };
    if (window.selltruBuilders?.[kind]) frame.srcdoc = window.selltruBuilders[kind];
    else if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') frame.src = '/' + kind;
    else {
      box.append(node('p', 'This builder is unavailable.'));
      return;
    }
    box.append(frame);
  }
  window.addEventListener('selltru:records', ({ detail: { rows } }) => {
    const host = el('#queue-tools');
    host.replaceChildren(
      button('Weekly briefing', () => briefing(rows), 'primary'),
      node('span', 'Document examples'),
    );
    for (const [key, [title]] of Object.entries(docs)) host.append(button(title, () => builder(key)));
  });
  window.addEventListener('selltru:record', ({ detail: { record } }) => {
    const host = el('#account-tools');
    const read = () => ({
      ...record,
      ...Object.fromEntries(new FormData(el('#edit'))),
      blocked: record.blocked || closed(record),
    });
    host.replaceChildren(button('Call prep & drafts', () => prepare(read()), 'primary'));
    for (const [key, [title]] of Object.entries(docs)) host.append(button(title, () => builder(key, read())));
  });
  window.addEventListener('selltru:lock', () => {
    dismiss(true);
    for (const id of ['#queue-tools', '#account-tools']) el(id).replaceChildren();
  });
})();
