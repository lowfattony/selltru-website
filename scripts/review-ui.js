// Bundled with the shared review renderer by review-builder.mjs.
const $ = (id) => document.getElementById(id);
$('brand').innerHTML = logo;
const titles = ['Account', 'Channels', 'Trend history', 'Inventory', 'Meeting'];
const bounds = { channels: [1, 3], history: [0, 4], inventory: [1, 6], agenda: [1, 5], actions: [1, 6] };
const singular = {
  channels: 'channel',
  history: 'earlier month',
  inventory: 'item',
  agenda: 'agenda item',
  actions: 'action',
};
let model = structuredClone(example),
  index = 0,
  dirty = false;
const blank = (shape) =>
  Array.isArray(shape)
    ? []
    : typeof shape === 'object'
      ? Object.fromEntries(Object.entries(shape).map(([key, v]) => [key, blank(v)]))
      : typeof shape === 'number'
        ? null
        : '';
const get = (path) => path.split('.').reduce((o, k) => o[k], model);
const today = new Date();
function monthOffset(diff) {
  const t = new Date(Date.UTC(today.getFullYear(), today.getMonth() + diff, 1));
  return t.toISOString().slice(0, 7);
}
function clear({ company = '', owner = '' } = {}) {
  const clean = blank(example);
  for (const [key, [minimum]] of Object.entries(bounds))
    if (minimum) clean[key].push(blank(example[key][0]));
  clean.sample = false;
  clean.month = monthOffset(-1);
  clean.brand = String(company || '').slice(0, 48);
  clean.lead = String(owner || '').slice(0, 50);
  return clean;
}
const notify = (value = '', err = false) => {
  $('notice').textContent = value;
  $('notice').classList.toggle('error', err);
};
function field(path, label, type = 'text', max = 180) {
  const value = esc(get(path) ?? '');
  const attrs = `data-path="${path}" required`;
  let control;
  if (type === 'area') control = `<textarea ${attrs} maxlength="${max}" rows="3">${value}</textarea>`;
  else {
    const limits =
      type === 'number'
        ? `min="${path.endsWith('.minutes') ? 1 : 0}" max="${max}" step="${path.endsWith('.daily') ? 'any' : /\.(minutes|nextDays|units)$/.test(path) ? 1 : 0.01}"`
        : type === 'text'
          ? `maxlength="${max}"`
          : '';
    control = `<input ${attrs} type="${type}" ${limits} value="${value}">`;
  }
  return `<label>${label}${control}</label>`;
}
const note = (name, label, length) => field(name, label, 'area', length);
const number = (name, label, max = 999999999) => field(name, label, 'number', max);
const grid = (...items) => `<div class="grid">${items.join('')}</div>`;
const finance = (prefix) =>
  grid(
    ...fields.map((f, i) =>
      number(prefix + '.' + f, ['Net sales', 'Landed product cost', 'Variable fees', 'Ad spend'][i]),
    ),
  );
function group(key, entry) {
  const [min, max] = bounds[key];
  return (
    model[key]
      .map(
        (_, i) => `<article><div class="row"><strong>${singular[key]} ${i + 1}</strong>
 ${model[key].length > min ? `<button type="button" class="remove" data-group="${key}" data-remove="${i}">Remove</button>` : ''}</div>
 ${entry(key + '.' + i, i)}</article>`,
      )
      .join('') +
    (model[key].length < max
      ? `<button type="button" class="add" data-group="${key}">+ Add ${singular[key]}</button>`
      : '')
  );
}
function content() {
  switch (index) {
    case 0:
      return (
        `<p>Start with the decision your client needs to make. Every field appears in the report.</p>` +
        grid(
          field('brand', 'Brand', 'text', 48),
          field('lead', 'Account lead', 'text', 50),
          field('month', 'Reporting month', 'month'),
          field('review', 'Meeting date', 'date'),
        ) +
        note('overview', 'Executive summary', 230) +
        note('analysis', 'What changed and why', 345) +
        note('sources', 'Sources and reporting cutoff', 260)
      );
    case 1:
      return (
        '<p>Enter USD after discounts and returns. Exclude fixed overhead and agency retainers. Use zero for no spend.</p>' +
        group(
          'channels',
          (p) =>
            field(p + '.name', 'Channel name', 'text', 42) +
            '<h3>Previous month</h3>' +
            finance(p + '.previous') +
            '<h3>Reporting month</h3>' +
            finance(p + '.current') +
            number(p + '.proposed', 'Proposed monthly ad spend') +
            note(p + '.decision', 'Budget decision', 180),
        ) +
        note('safeguard', 'When to pause or revisit the test', 245)
      );
    case 2:
      return (
        '<p>Optional. Add up to four earlier months of combined channel results. The chart already includes the two months in Channels. Each new row goes at the top, before the earliest month.</p>' +
        group('history', (p, i) => {
          let label = '';
          if (/^20\d\d-(0[1-9]|1[0-2])$/.test(model.month)) {
            const date = new Date(model.month + '-01T00:00:00Z');
            date.setUTCMonth(date.getUTCMonth() - 1 - model.history.length + i);
            label = date.toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
              timeZone: 'UTC',
            });
          }
          return '<h3>' + esc(label) + '</h3>' + finance(p);
        })
      );
    case 3:
      return (
        '<p>Use the same date for each stock count. ETA means days until the new units are sellable.</p>' +
        group('inventory', (p) =>
          grid(
            field(p + '.item', 'Channel and item', 'text', 65),
            number(p + '.units', 'Available units', 1000000000),
            number(p + '.daily', 'Daily unit demand', 100000000),
            number(p + '.nextDays', 'ETA in days', 3650),
          ),
        ) +
        note('inventoryCall', 'Inventory recommendation', 270)
      );
    case 4:
      return (
        '<p>List the decisions you’ll cover and give every next step an owner.</p><h3>Agenda</h3>' +
        group(
          'agenda',
          (p) => field(p + '.topic', 'Topic', 'text', 140) + number(p + '.minutes', 'Minutes', 120),
        ) +
        '<h3>Commitments</h3>' +
        group(
          'actions',
          (p) =>
            grid(field(p + '.owner', 'Owner', 'text', 48), field(p + '.due', 'Due date', 'date')) +
            note(p + '.task', 'Action', 180),
        )
      );
  }
}
function stats() {
  $('name').textContent = model.brand || 'Untitled review';
  $('month').textContent = model.month || 'Choose reporting month';
  $('mode').textContent = model.sample
    ? 'Fictional example · Start new for a client'
    : 'Private client review';
  let s;
  try {
    s = summary(model.channels.map((c) => c.current));
  } catch {}
  for (const [key, id] of [
    ['sales', 'sales'],
    ['ads', 'spend'],
    ['contribution', 'net'],
    ['margin', 'pct'],
  ])
    $(id).textContent = s ? (key === 'margin' ? pct(s[key]) : usd(s[key])) : '—';
}
function render(move = true) {
  $('editor').innerHTML = `<h2 tabindex="-1">${titles[index]}</h2>` + content();
  document.querySelector('nav').innerHTML = titles
    .map(
      (title, i) =>
        `<button data-page="${i}" ${i === index ? 'aria-current="step"' : ''}><span>0${i + 1}</span>${title}</button>`,
    )
    .join('');
  $('previous').disabled = index === 0;
  $('next').textContent = index === 4 ? 'Preview & print' : 'Next · ' + titles[index + 1] + ' →';
  stats();
  if (move) {
    const h = $('editor').querySelector('h2');
    h.focus({ preventScroll: true });
    h.scrollIntoView({ block: 'start' });
  }
}
function replace(data) {
  if (dirty && !window.confirm('Replace this review? Unsaved edits in this tab will be discarded.'))
    return false;
  index = 0;
  dirty = false;
  model = data;
  notify();
  render(false);
  window.scrollTo(0, 0);
  return true;
}
window.prefillReview = (input) => replace(clear(input));
$('new').onclick = () => replace(clear());
$('sample').onclick = () => replace(structuredClone(example));
document.querySelector('form').onsubmit = (e) => e.preventDefault();
$('editor').oninput = (e) => {
  const node = e.target;
  if (!node.dataset.path) return;
  node.setCustomValidity('');
  const parts = node.dataset.path.split('.'),
    key = parts.pop();
  const parent = parts.reduce((o, k) => o[k], model);
  parent[key] =
    node.type === 'number'
      ? Number.isFinite(node.valueAsNumber)
        ? node.valueAsNumber
        : null
      : node.value;
  dirty = true;
  notify();
  stats();
};
$('editor').onclick = (e) => {
  const { group: key, remove } = e.target.dataset;
  if (!key) return;
  if (remove === undefined) {
    const newItem = blank(example[key][0]);
    if (key === 'history') model[key].unshift(newItem);
    else model[key].push(newItem);
  } else {
    if (!confirm('Remove this ' + singular[key] + ' from the review?')) return;
    model[key].splice(Number(remove), 1);
  }
  dirty = true;
  notify();
  render(false);
  if (remove === undefined)
    $('editor')
      .querySelector(`[data-path^="${key}.${key === 'history' ? 0 : model[key].length - 1}."]`)
      .focus();
};
document.querySelector('nav').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  index = Number(b.dataset.page);
  render();
};
$('previous').onclick = () => {
  if (index > 0) {
    index--;
    render();
  }
};
$('next').onclick = () => {
  if (index === 4) openPreview();
  else {
    index++;
    render();
  }
};

function save(data, type, ext) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.download = 'SellTru-' + (model.sample ? 'example' : 'review') + '-' + (model.month || 'draft') + ext;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function generate() {
  const old = index;
  for (index = 0; index < titles.length; index++) {
    render(false);
    const fields = [...document.querySelectorAll('[data-path]')];
    const bad = fields.find(
      (el) =>
        !el.checkValidity() || !el.value.trim() || (el.value.length > el.maxLength && el.maxLength > 0),
    );
    if (bad) {
      notify('Check ' + titles[index] + ' before exporting.', true);
      if (!bad.value.trim()) bad.setCustomValidity('Enter a value before exporting.');
      if (bad.maxLength > 0 && bad.value.length > bad.maxLength)
        bad.setCustomValidity('Shorten to ' + bad.maxLength + ' characters or fewer.');
      bad.focus();
      bad.reportValidity();
      return;
    }
  }
  index = old;
  render(false);
  try {
    const output = renderReview(model, theme, nonce);
    notify();
    return output;
  } catch (err) {
    notify(err.message, true);
    $('notice').scrollIntoView();
  }
}
function openPreview() {
  const out = generate();
  if (!out) return;
  document.querySelector('iframe').srcdoc = out;
  document.querySelector('dialog').showModal();
}
$('preview').onclick = openPreview;
$('close').onclick = () => document.querySelector('dialog').close();
document.querySelector('dialog').onclose = () =>
  document.querySelector('iframe').removeAttribute('srcdoc');
$('export').onclick = () => {
  const report = generate();
  if (report) save(report, 'text/html', '.html');
};
$('save').onclick = () => {
  let payload = model;
  try {
    calculate(model);
  } catch {
    payload = { draftVersion: 1, review: model };
  }
  save(JSON.stringify(payload, null, 2), 'application/json', '.json');
  notify('JSON download requested. Check your downloads before closing this tab.');
};
function normalize(value, shape, key) {
  if (Array.isArray(shape)) {
    range(value, key, ...bounds[key]);
    return value.map((row) => normalize(row, shape[0], key));
  }
  if (typeof shape === 'object') {
    check(value && typeof value === 'object' && !Array.isArray(value), 'Invalid input in ' + key);
    return Object.fromEntries(Object.entries(shape).map(([k, sub]) => [k, normalize(value[k], sub, k)]));
  }
  if (typeof shape === 'number' && value === null) return null;
  check(typeof value === typeof shape, 'Invalid input in ' + key);
  return value;
}
$('load').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    check(f.size < 160000, 'File too large');
    const raw = JSON.parse(await f.text()),
      draft = raw?.draftVersion === 1;
    const data = normalize(draft ? raw.review : raw, example, 'review');
    if (!draft) calculate(data);
    else check(!data.month || /^20\d\d-(0[1-9]|1[0-2])$/.test(data.month), 'Invalid reporting month');
    if (replace(data)) notify('Review loaded from this device.');
  } catch {
    notify('Could not open this file. Choose a JSON file saved by this builder.', true);
  }
};
render(false);
