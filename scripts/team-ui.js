(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const demo = document.body.dataset.mode === 'demo';
  const standalone = document.body.dataset.mode === 'standalone';
  const local = standalone || document.body.dataset.mode === 'local';
  const stages = {
    new: 'New',
    contacted: 'Contacted',
    booked: 'Booked',
    proposal: 'Proposal',
    won: 'Client',
    lost: 'Lost',
    churned: 'Churned',
  };
  const steps = {
    kickoff: 'Kickoff held',
    access: 'Account access confirmed',
    baseline: 'Baseline agreed',
    plan: 'Plan approved',
  };
  const esc = (s) =>
    String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const usd = (v) =>
    v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const sum = (list, k) => usd(list.reduce((t, r) => t + (r[k] || 0), 0));
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const fmt = (d) =>
    new Date(typeof d === 'string' ? d + 'T12:00:00' : d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  const signed = (d) => d.stage === 'won';
  const closed = (d) => ['lost', 'churned'].includes(d.stage);
  const lead = (d) => !signed(d) && !closed(d);
  const brand = (d) => d.company || d.email;
  const source = (d) =>
    [d.source, d.inquirySource, d.channel, d.campaign].filter(Boolean).join(' / ') || 'Unattributed';
  let access = demo ? 'demo' : '',
    rows = [],
    view = 'Work queue',
    limit = 50,
    record = null,
    session = 0,
    last = Date.now(),
    timer;
  const today = () => iso(new Date());
  const short = (d) => (d === today() ? 'Today' : fmt(d));
  const tasks = (d) => {
    if (closed(d)) return [];
    const dates = [];
    if (d.cancellationReview)
      dates.push({ date: iso(new Date(d.cancellationReview)), text: 'Review canceled meeting' });
    if (d.followUp) dates.push({ date: d.followUp, text: d.nextAction || 'Follow up' });
    if (signed(d)) {
      if (d.reviewDate) dates.push({ date: d.reviewDate, text: 'Monthly review' });
      if (d.renewalDate) dates.push({ date: d.renewalDate, text: 'Renewal' });
    }
    if (!d.followUp && d.stage === 'new')
      dates.push({ date: iso(new Date(d.created)), text: d.nextAction || 'Review inquiry' });
    return dates.sort((a, b) => a.date.localeCompare(b.date));
  };
  const due = (d) => tasks(d)[0]?.date || '9999-12-31';
  const options = (object, selected) =>
    Object.entries(object)
      .map(
        ([key, label]) =>
          '<option value="' +
          esc(key) +
          '" ' +
          (key === selected ? 'selected' : '') +
          '>' +
          esc(label) +
          '</option>',
      )
      .join('');
  const rowButton = (d) => 'data-index="' + rows.indexOf(d) + '"';
  const empty = (t) => '<p class="empty">' + t + '</p>';

  function render() {
    window.dispatchEvent(new CustomEvent('selltru:records', { detail: { rows: structuredClone(rows) } }));
    const active = rows.filter(signed),
      open = rows.filter(lead),
      proposals = rows.filter((d) => d.stage === 'proposal');
    const queue = rows.filter((d) => !closed(d));
    const dueNow = queue.filter((d) => due(d) <= today());
    const overdue = dueNow.filter((d) => due(d) < today()).length;
    const metric = (title, value, detail) =>
      '<div class="metric"><span>' + title + '</span><b>' + value + '</b><small>' + detail + '</small></div>';
    $('#metrics').innerHTML =
      metric('Due by today', dueNow.length, overdue + ' overdue') +
      metric(
        'Open opportunities',
        open.length,
        open.filter((d) => d.stage === 'new').length + ' new inquiries',
      ) +
      metric('Proposed monthly fees', sum(proposals, 'proposal'), proposals.length + ' open proposals') +
      metric('Signed monthly fees', sum(active, 'mrr'), active.length + ' active clients');
    const owners = Array.from(new Set(rows.map((d) => d.owner).filter(Boolean))).sort();
    const prior = $('#owner').value;
    $('#owner').innerHTML =
      '<option value="">All owners</option><option value="-">Unassigned</option>' +
      owners.map((o) => '<option value="o' + esc(o) + '">' + esc(o) + '</option>').join('');
    if (prior) $('#owner').value = prior;
    if ($('#owner').selectedIndex < 0) $('#owner').value = '';
    const list = queue
      .filter((d) => signed(d) && d.reviewDate)
      .sort((a, b) => a.reviewDate.localeCompare(b.reviewDate));
    const onboard = active.filter((d) => (d.onboarding || []).length < 4);
    const rail = (title, list, detail) =>
      '<section class="railcard"><div class="split"><h3>' +
      title +
      '</h3><strong>' +
      list.length +
      '</strong></div>' +
      (list.length
        ? list
            .map(
              (d) =>
                '<button ' +
                rowButton(d) +
                '>' +
                esc(brand(d)) +
                '<small>' +
                esc(detail(d)) +
                '</small></button>',
            )
            .join('')
        : '<small>Nothing scheduled</small>') +
      '</section>';
    $('#rail').innerHTML =
      rail('Monthly reviews', list, (d) => short(d.reviewDate) + ' · ' + (d.owner || 'Unassigned')) +
      rail(
        'Onboarding',
        onboard,
        (d) =>
          (d.onboarding || []).length +
          ' of 4 · ' +
          Object.entries(steps).find(([k]) => !(d.onboarding || []).includes(k))[1],
      ) +
      rail(
        'Renewals',
        active.filter((d) => d.renewalDate).sort((a, b) => a.renewalDate.localeCompare(b.renewalDate)),
        (d) => short(d.renewalDate) + ' · ' + usd(d.mrr || 0),
      );
    $('#asof').textContent =
      fmt(Date.now()) +
      '  ·  Last refresh ' +
      new Date(last).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    filter();
  }
  const views = {
    'Work queue': (d) => !closed(d),
    Opportunities: lead,
    Clients: signed,
    Renewals: signed,
    Closed: closed,
    Sources: () => true,
  };
  $('#tabs').innerHTML = Object.keys(views)
    .map((k) => '<button>' + k + '</button>')
    .join('');
  $('#stageFilter').innerHTML = '<option value="">All stages</option>' + options(stages);
  function filter() {
    $('#stageFilter').disabled = view === 'Renewals';
    const stage = $('#stageFilter').value,
      owner = $('#owner').value,
      q = $('#q').value.trim().toLowerCase();
    for (const el of $('#tabs').children) el.setAttribute('aria-pressed', String(el.textContent === view));
    const list = rows
      .filter(
        (d) =>
          views[view](d) &&
          (!stage || stage === d.stage) &&
          (!owner || (d.owner ? 'o' + d.owner : '-') === owner) &&
          [d.email, d.company, d.priority, d.marketplace, source(d)].join(' ').toLowerCase().includes(q),
      )
      .sort((a, b) => due(a).localeCompare(due(b)) || a.created - b.created);
    $('#more').hidden = view === 'Sources' || list.length <= limit;
    if (!list.length) {
      $('#list').innerHTML = empty(
        rows.length ? 'No matches. Try another filter.' : 'No contacts yet. Add an account to get started.',
      );
      return;
    }
    if (view === 'Renewals') {
      const accounts = list.map((d) => ({ d, ...window.selltruRenewal(d) }));
      const bands = ['Past due', 'Next 30 days', 'Missing date', 'Later'];
      const grouped = bands.map((label) => accounts.filter((item) => item.group === label)
        .sort((a, b) => a.delta - b.delta || b.d.mrr - a.d.mrr));
      const summary = grouped.map((items, i) =>
        '<div><span>' + bands[i] + '</span><b>' + sum(items.map((item) => item.d), 'mrr') +
        '</b><small>' + items.length + (items.length === 1 ? ' client' : ' clients') + '</small></div>'
      ).join('');
      $('#list').innerHTML = '<section class="renewals"><h3>Monthly fees by renewal date</h3>' +
        '<div class="bands">' + summary + '</div><p>Open a client to update terms, schedule a review or draft a renewal email.</p></section>' +
        grouped.flat().slice(0, limit).map(({d, action, group, delta}) =>
          '<button class="renewal" ' + rowButton(d) + '><span><b>' + esc(brand(d)) +
          '</b><small>' + esc(d.owner || 'Unassigned') + ' · ' + usd(d.mrr) + '/mo</small></span>' +
          '<span class="' + (delta !== null && delta < 0 ? 'due' : '') + '">' +
          esc(d.renewalDate ? short(d.renewalDate) : 'No date') + '<small>' + group + '</small></span>' +
          '<span>' + esc(action) + '<small>' + (d.reviewDate ? 'Review · ' + short(d.reviewDate) : 'No review scheduled') +
          '</small></span></button>'
        ).join('');
      return;
    }
    if (view === 'Sources') {
      const groups = new Map();
      list.forEach((d) => {
        const key = source(d);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(d);
      });
      $('#list').innerHTML =
        '<div class="row sources"><span>First source</span><span>Contacts</span><span>Clients</span><span>Monthly fees</span></div>' +
        [...groups]
          .map(
            ([name, items]) =>
              '<div class="row sources"><b>' +
              esc(name) +
              '</b><span>' +
              items.length +
              ' contacts</span><span>' +
              items.filter(signed).length +
              ' clients</span><b>' +
              sum(items.filter(signed), 'mrr') +
              '</b></div>',
          )
          .join('');
      return;
    }
    $('#list').innerHTML =
      '<div class="row"><span>Account</span><span>Stage</span><span>Next action</span><span>Owner</span><span></span></div>' +
      list
        .slice(0, limit)
        .map((d) => {
          const task = tasks(d)[0];
          const initials = brand(d)
            .trim()
            .split(/\s+/)
            .map((w) => w[0])
            .slice(0, 2)
            .join('')
            .toUpperCase();
          const context = signed(d) ? usd(d.mrr || 0) + ' / month' : d.priority || d.marketplace || d.source;
          return (
            '<button class="row" ' +
            rowButton(d) +
            '><span class="person"><span aria-hidden="true" class="initials">' +
            esc(initials) +
            '</span><span><b>' +
            esc(brand(d)) +
            '</b><small>' +
            esc(context) +
            '</small></span></span><span class="tag ' +
            esc(d.stage) +
            '">' +
            esc(stages[d.stage]) +
            '</span><span>' +
            esc(task?.text || (closed(d) ? 'Closed' : d.nextAction || 'Set a follow-up')) +
            '<small class="' +
            (task?.date < today() ? 'due' : '') +
            '">' +
            esc(task ? short(task.date) : '') +
            (d.blocked ? ' · Notes stopped' : '') +
            '</small></span><span>' +
            esc(d.owner || 'Unassigned') +
            '</span><span aria-hidden="true" class="arrow">›</span></button>'
          );
        })
        .join('');
  }
  function edit(d) {
    record = d || {};
    const r = record;
    const field = (key, label, type = 'text', extra = '') =>
      '<label>' +
      label +
      '<input name="' +
      key +
      '" type="' +
      type +
      '" ' +
      (type === 'date'
        ? 'min="2000-01-01" max="9999-12-31"'
        : type === 'number'
          ? 'min="0" max="99999999" step="1"'
          : 'maxlength="' + (key === 'email' ? 254 : key === 'nextAction' ? 240 : 120) + '"') +
      ' value="' +
      esc(r[key] ?? '') +
      '" ' +
      extra +
      '></label>';
    const check = (key, label, checked) =>
      '<label class="check"><input type="checkbox" name="' +
      key +
      '" ' +
      (checked ? 'checked' : '') +
      '>' +
      label +
      '</label>';
    $('#record-title').textContent = d ? brand(d) : 'Add account';
    $('#record-context').textContent = d ? source(d) + ' · ' + fmt(d.created) : 'Manual entry';
    const choices = { ...stages };
    if (!signed(r) && r.stage !== 'churned') delete choices.churned;
    $('#edit').innerHTML =
      '<div class="grid">' +
      field('company', 'Brand') +
      field('email', 'Email', 'email', d ? 'readonly' : 'required') +
      field('priority', 'Priority') +
      field('marketplace', 'Marketplace') +
      '</div>' +
      (d
        ? '<p class="note">Ad spend · ' +
          esc(d.adspend || 'Unspecified') +
          '     Revenue · ' +
          esc(d.revenue || 'Unspecified') +
          '</p>'
        : '') +
      (d?.cancellationReview
        ? '<p class="note">Meeting canceled. Check the calendar and agree on a next step. Field notes remain stopped.</p>' +
          check('resolveCancellation', 'Cancellation reviewed', false)
        : '') +
      '<h3>Relationship</h3><div class="grid"><label>Stage<select name="stage">' +
      options(choices, r.stage) +
      '</select></label>' +
      field('owner', 'Owner') +
      field('proposal', 'Proposed monthly fee ($)', 'number') +
      field('mrr', 'Signed monthly fee ($)', 'number') +
      field('nextAction', 'Next action') +
      field('followUp', 'Follow-up date', 'date') +
      '</div>' +
      '<section id="client"><h3>Onboarding</h3><div class="grid">' +
      Object.entries(steps)
        .map(([k, v]) => check(k, v, r.onboarding?.includes(k)))
        .join('') +
      '</div>' +
      '<h3>Client review</h3><div class="grid">' +
      field('reviewDate', 'Next monthly review', 'date') +
      field('renewalDate', 'Renewal', 'date') +
      '<label class="full">Review notes<textarea name="reviewNotes" rows="4" maxlength="2000" placeholder="Outcomes, risks and decisions for next month">' +
      esc(r.reviewNotes) +
      '</textarea></label><div class="full">' +
      check('completeReview', 'Record this review and schedule the next one in a month', false) +
      '</div></div></section>' +
      (r.reviewHistory || [])
        .slice()
        .reverse()
        .map((h) => '<p class="note"><b>' + fmt(h.at) + '</b><br>' + esc(h.notes) + '</p>')
        .join('') +
      (d
        ? '<h3>Stage history</h3>' +
          (d.history || [{ stage: d.stage, at: d.created }])
            .slice()
            .reverse()
            .map(
              (h) =>
                '<p>' + fmt(h.at) + ' · ' + esc(stages[h.stage]) + (h.mrr ? ' · ' + usd(h.mrr) : '') + '</p>',
            )
            .join('') +
          (local
            ? standalone
              ? '<p class="note">Changes stay in this tab until you download a backup. No email will be sent.</p>'
              : '<p class="note">Stored on this computer. No email will be sent. Changes here do not affect remote subscriptions.</p>'
            : '<h3>Field notes</h3><p>' +
              (d.blocked
                ? 'Unsubscribed'
                : d.flow?.paused
                  ? 'Delivery paused'
                  : !d.flow
                    ? 'Off'
                    : !d.flow.confirmed
                      ? 'Unconfirmed'
                      : d.flow.due
                        ? 'Scheduled'
                        : 'Finished') +
              '. Moving past New stops automated notes.</p>' +
              (d.blocked ? '' : '<button type="button" id="stop">Stop field notes</button>'))
        : '');
    $('#error').textContent = '';
    const f = $('#edit').elements;
    function showClient() {
      const client = f.stage.value === 'won';
      $('#client').hidden = !client;
      f.mrr.disabled = !client;
      f.mrr.required = client;
      f.mrr.min = client ? 1 : 0;
      if (!client) f.completeReview.checked = false;
      if (client && !signed(r) && !f.mrr.value && f.proposal.value) f.mrr.placeholder = 'Enter signed amount';
    }
    f.stage.onchange = showClient;
    showClient();
    if ($('#stop'))
      $('#stop').onclick = () => {
        if (confirm('Stop field notes permanently? Unsaved account edits will be discarded.'))
          save({ action: 'stop', email: d.email });
      };
    $('#account-tools').replaceChildren();
    $('#account-editor').showModal();
    window.dispatchEvent(new CustomEvent('selltru:record', { detail: { record: structuredClone(record) } }));
    $('#fields').scrollTop = 0;
    if (!d) f.company.focus();
  }
  $('#edit').onsubmit = (e) => {
    e.preventDefault();
    const f = e.currentTarget.elements;
    const patch = {};
    if (f.resolveCancellation?.checked) patch.resolveCancellation = true;
    for (const k of ['company', 'priority', 'marketplace', 'owner', 'stage', 'nextAction', 'followUp'])
      patch[k] = f[k].value.trim();
    patch.proposal = Number(f.proposal.value);
    if (signed(patch)) {
      patch.mrr = Number(f.mrr.value);
      patch.reviewDate = f.reviewDate.value;
      patch.renewalDate = f.renewalDate.value;
      patch.reviewNotes = f.reviewNotes.value.trim();
      patch.onboarding = Object.keys(steps).filter((k) => f[k].checked);
      if (f.completeReview.checked) patch.completeReview = true;
    } else if (
      signed(record) &&
      !confirm('This removes the signed monthly fee from active revenue. Continue?')
    )
      return;
    save({ action: 'save', email: f.email.value.trim().toLowerCase(), version: record.version || 0, patch });
  };
  let pending = false;
  async function api(body) {
    if (standalone) return window.selltruDesk.request(body);
    const token = session;
    const response = await fetch('/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Team-Access': access },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(24000),
    });
    const data = await response.json();
    if (session !== token) throw new Error('Session locked.');
    if (!response.ok)
      throw new Error(
        response.status === 401
          ? 'Check the local unlock code.'
          : response.status === 409
            ? 'This account has changed. Copy your edits, close and refresh before trying again.'
            : response.status === 400
              ? data.error || 'Check your entries.'
              : 'Cannot confirm the request. Refresh before retrying.',
      );
    return data;
  }
  async function save(payload) {
    if (pending) return;
    pending = true;
    const buttons = [...$('#editor-shell').querySelectorAll('button')];
    buttons.forEach((b) => (b.disabled = true));
    const token = session;
    try {
      const row = await api(payload);
      if (payload.action === 'stop') {
        record.blocked = true;
        record.flow = null;
        rows = await api({ action: 'report' });
      } else {
        if (!row?.email) throw new Error('Refresh to verify the saved account.');
        if (record.email) rows[rows.indexOf(record)] = row;
        else rows.unshift(row);
      }
      $('#account-editor').close();
      $('#status').textContent =
        payload.action === 'stop' ? 'Field notes stopped.' : 'Saved ' + brand(row) + '.';
      render();
    } catch (err) {
      if (session === token) $('#error').textContent = err.message;
    } finally {
      pending = false;
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  async function refresh() {
    if (pending) return;
    const token = session;
    pending = true;
    $('#refresh').disabled = true;
    $('#status').textContent = 'Loading accounts…';
    try {
      rows = await api({ action: 'report' });
      last = Date.now();
      render();
      $('#status').textContent = '';
      $('main').hidden = false;
      $('#lock').hidden = demo || standalone;
      $('#login').hidden = true;
      touch();
    } catch (err) {
      if (session === token) $('#status').textContent = err.message;
    } finally {
      pending = false;
      $('#refresh').disabled = false;
    }
  }
  function lock() {
    session++;
    window.dispatchEvent(new Event('selltru:lock'));
    access = '';
    rows = [];
    record = null;
    $('#account-editor').close();
    $('main').hidden = $('#lock').hidden = true;
    for (const key of [
      'edit',
      'account-tools',
      'queue-tools',
      'record-title',
      'record-context',
      'list',
      'metrics',
      'rail',
      'owner',
      'error',
      'status',
    ])
      $('#' + key).replaceChildren();
    $('#q').value = '';
    $('#login').hidden = false;
    $('#stageFilter').value = '';
    view = 'Work queue';
  }
  function touch() {
    if (demo || standalone || !access) return;
    clearTimeout(timer);
    timer = setTimeout(lock, 15 * 60 * 1000);
  }
  $('#login').onsubmit = (e) => {
    e.preventDefault();
    if (pending) return;
    access = $('#code').value.trim();
    $('#code').value = '';
    refresh();
  };
  $('#lock').onclick = lock;
  $('#refresh').onclick = refresh;
  $('#create').onclick = () => {
    if (!pending) edit();
  };
  $('#tabs').onclick = (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    view = e.target.textContent;
    $('#stageFilter').value = '';
    limit = 50;
    filter();
  };
  $('#more').onclick = () => {
    limit += 50;
    filter();
  };
  for (const key of ['q', 'owner', 'stageFilter'])
    $('#' + key).oninput = () => {
      limit = 50;
      filter();
    };
  $('main').addEventListener('click', (e) => {
    const row = e.target.closest('[data-index]');
    if (!pending && row) edit(rows[row.dataset.index]);
  });
  $('#account-editor').oncancel = (e) => {
    if (pending) e.preventDefault();
  };
  $('#close').onclick = $('#cancel').onclick = () => $('#account-editor').close();
  $('#mode').textContent = demo
    ? 'Demo · Fictional data'
    : local
      ? 'Local · This device only'
      : 'Private workspace';
  if (standalone) {
    window.selltruDesk.mount(() => {
      $('#stageFilter').value = $('#q').value = $('#owner').value = '';
      limit = 50;
      view = 'Work queue';
      $('#edit').replaceChildren();
      $('#account-tools').replaceChildren();
      $('#record-title').textContent = $('#record-context').textContent = '';
      record = null;
      refresh();
    });
    refresh();
  } else if (demo) refresh();
  else {
    $('#login').hidden = false;
    window.addEventListener('pagehide', lock);
    for (const event of ['pointerdown', 'keydown']) document.addEventListener(event, touch);
  }
})();
