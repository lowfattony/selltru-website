import { formspreeRows } from './import.mjs';
import { stages, editable, updateRecord } from '../netlify/lib/pipeline.mjs';
import { samples } from './team-samples.mjs';

// Each window owns an in-memory workspace, isolated from the example accounts.
// Only explicit downloads write data. No storage APIs, analytics or network calls.
const $ = (s) => document.querySelector(s);
const examples = new Map(samples().map((row) => [row.email, row]));
let personal = new Map();
let demonstration = true,
  dirty = false,
  busy = false,
  refresh;
const active = () => (demonstration ? examples : personal);
const notice = (text) => ($('#desk-message').textContent = text);

const editor = $('#account-editor');
const choose = $('#desk-file');
const vault = $('#vault');
const password = $('#vault-key');
const repeat = $('#vault-repeat');
const protect = $('#vault-form');
const encoder = new TextEncoder();
const magic = 'SELLTRU-DESK-V1\n';
let restore = null;
function bar() {
  $('#mode').textContent = demonstration ? 'Demo · Fictional data' : 'Private · Offline';
  $('#switch-space').textContent = demonstration
    ? personal.size
      ? 'Return to my accounts'
      : 'Start my workspace'
    : 'View demo';
  $('#backup').disabled = demonstration || !personal.size;
  $('#desk-state').textContent = dirty
    ? 'Unsaved changes in your workspace. Download a backup before closing this tab.'
    : demonstration
      ? 'Try the demo with sample data. Use your private workspace for real accounts.'
      : 'Only in this tab. Keep a private backup to resume later.';
  $('#desk-state').classList.toggle('warn', dirty);
  $('#desk-clear').hidden = !personal.size;
}
function swap(mode) {
  $('#confirm-download').hidden = true;
  demonstration = mode;
  window.dispatchEvent(new Event('selltru:lock'));
  refresh();
  bar();
}
function validAddress(email) {
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))
    throw new Error('Enter a valid email address.');
}
function request(payload) {
  const rows = active();
  if (payload.action === 'report') return structuredClone([...rows.values()]);
  if (payload.action !== 'save') throw new Error('Unsupported operation');
  const { email, version, patch } = payload;
  validAddress(email);
  const old = rows.get(email);
  if ((old?.version || 0) !== version)
    throw new Error('An account already uses that address. Open it from the queue.');
  const next = updateRecord(old, email, editable(patch), Date.now(), 'Team');
  next.version = version + 1;
  rows.set(email, next);
  if (!demonstration) {
    dirty = true;
    $('#confirm-download').hidden = true;
  }
  bar();
  notice(demonstration ? 'Demo changes last until you close this tab.' : '');
  return structuredClone(next);
}
async function importCsv(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('Choose a Formspree CSV under 10 MB.');
  const entries = formspreeRows(await file.text());
  const additions = entries.filter((row) => !personal.has(row.email));
  if (!additions.length)
    throw new Error('No new completed inquiries found. Existing accounts stay unchanged.');
  if (
    !confirm(
      'Add ' +
        additions.length +
        ' new contacts to your private workspace? Existing accounts stay unchanged. No emails will be sent.',
    )
  )
    return;
  for (const {
    email,
    created,
    company,
    priority,
    adspend,
    revenue,
    marketplace,
    source,
    utm_source,
    utm_campaign,
  } of additions) {
    const row = updateRecord(
      undefined,
      email,
      editable({ company, marketplace, priority }),
      created || Date.now(),
      source,
    );
    personal.set(email, {
      ...row,
      adspend,
      revenue,
      channel: utm_source,
      campaign: utm_campaign,
      version: 1,
    });
  }
  dirty = true;
  swap(false);
  notice('Added ' + additions.length + ' accounts. No subscriptions created.');
}
// Authenticated binary backups. Each export receives a new salt, nonce and derived key.
async function transform(direction, data, salt, iv) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password.value), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [direction],
  );
  return crypto.subtle[direction]({ name: 'AES-GCM', iv, additionalData: encoder.encode(magic) }, key, data);
}
async function backup() {
  if (password.value !== repeat.value) throw new Error('Passwords must match.');
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = encoder.encode(JSON.stringify([...personal.values()]));
  const output = new Blob([magic, salt, iv, await transform('encrypt', bytes, salt, iv)], {
    type: 'application/octet-stream',
  });
  const a = document.createElement('a');
  a.download = 'SellTru-' + new Date().toISOString().slice(0, 19).replaceAll(':', '-') + '.selltru';
  a.href = URL.createObjectURL(output);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  notice('Download requested. Verify the .selltru file and keep your password before closing this tab.');
  $('#confirm-download').hidden = false;
}
function validate(row) {
  validAddress(row.email);
  if (
    !Number.isSafeInteger(row.version) ||
    row.version < 1 ||
    !Number.isSafeInteger(row.created) ||
    !stages.includes(row.stage)
  )
    throw new Error();
  const patch = Object.fromEntries(
    [
      'company',
      'owner',
      'stage',
      'priority',
      'nextAction',
      'marketplace',
      'followUp',
      'mrr',
      'proposal',
      'onboarding',
      'reviewNotes',
      'reviewDate',
      'renewalDate',
    ]
      .filter((key) => key in row)
      .map((key) => [key, row[key]]),
  );
  const fields = editable(patch);
  const result = { email: row.email, created: row.created, version: row.version, ...fields };
  for (const key of ['revenue', 'adspend', 'source', 'campaign', 'channel'])
    if (typeof row[key] === 'string') result[key] = row[key].slice(0, 120);
  const time = (value) => {
    if (!Number.isSafeInteger(value) || !Number.isFinite(new Date(value).getTime())) throw new Error();
    return value;
  };
  result.updated = time(row.updated);
  result.history = row.history.map((h) => {
    if (!stages.includes(h.stage) || !Number.isSafeInteger(h.mrr)) throw new Error();
    return { at: time(h.at), stage: h.stage, mrr: h.mrr };
  });
  result.reviewHistory = (row.reviewHistory || []).map((h) => ({
    at: time(h.at),
    notes: editable({ reviewNotes: h.notes }).reviewNotes,
  }));
  return result;
}
async function load() {
  let imported;
  try {
    const bytes = new Uint8Array(await restore.arrayBuffer()),
      i = magic.length;
    if (new TextDecoder().decode(bytes.slice(0, i)) !== magic) throw new Error();
    const plain = await transform(
      'decrypt',
      bytes.slice(i + 28),
      bytes.slice(i, i + 16),
      bytes.slice(i + 16, i + 28),
    );
    const decoded = JSON.parse(new TextDecoder().decode(plain)).map(validate);
    imported = new Map(decoded.map((row) => [row.email, row]));
    if (!decoded.length || imported.size !== decoded.length) throw new Error();
  } catch {
    throw new Error('Could not open this backup. Check your password and file. Your workspace is unchanged.');
  }
  if (
    personal.size &&
    !confirm(
      'Replace all ' +
        personal.size +
        ' private accounts with ' +
        imported.size +
        ' accounts from this backup?' +
        (dirty ? ' Unsaved changes will be lost.' : ''),
    )
  )
    return;
  personal = imported;
  dirty = false;
  swap(false);
  notice('Restored ' + personal.size + ' private accounts.');
}
function unlock(file) {
  if (!crypto.subtle) {
    notice('Encrypted backups require a modern browser. Open the downloaded HTML file directly.');
    return;
  }
  restore = file;
  protect.reset();
  $('#vault-error').textContent = '';
  $('#vault-title').textContent = file ? 'Open your backup' : 'Protect your backup';
  $('#vault-info').textContent = file
    ? 'Enter the password you chose for this file.'
    : 'Use a unique password of 12 or more characters. Keep it in your password manager. SellTru cannot recover it.';
  $('#vault-action').textContent = file ? 'Open backup' : 'Download encrypted file';
  repeat.parentElement.hidden = repeat.disabled = !!file;
  vault.showModal();
  password.focus();
}
protect.onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  $('#vault-action').disabled = true;
  try {
    if (restore) await load();
    else await backup();
    vault.close();
  } catch (err) {
    $('#vault-error').textContent = err.message;
  } finally {
    busy = false;
    $('#vault-action').disabled = false;
  }
};
vault.oncancel = (e) => {
  if (busy) e.preventDefault();
};
vault.onclose = () => {
  restore = null;
  protect.reset();
};
$('#vault-cancel').onclick = () => {
  if (!busy) vault.close();
};
$('#backup').onclick = () => unlock(null);
$('#confirm-download').onclick = () => {
  if (confirm('Have you verified the downloaded backup and saved its password?')) {
    dirty = false;
    bar();
    notice('Backup marked as saved.');
    $('#confirm-download').hidden = true;
  }
};
$('#switch-space').onclick = () => {
  notice('');
  swap(!demonstration);
};
$('#desk-clear').onclick = () => {
  if (
    !confirm('Remove all private accounts from this tab?' + (dirty ? ' Unsaved changes will be lost.' : ''))
  )
    return;
  personal.clear();
  dirty = false;
  notice('');
  swap(false);
};
for (const [button, suffix] of [
  ['#import-csv', '.csv'],
  ['#restore', '.selltru'],
]) {
  $(button).onclick = () => {
    choose.value = '';
    choose.accept = suffix;
    choose.click();
  };
}
choose.onchange = async () => {
  const file = choose.files[0];
  if (!file) return;
  choose.value = '';
  try {
    if (!file.name.toLowerCase().endsWith(choose.accept))
      throw new Error('Choose a ' + choose.accept + ' file.');
    if (choose.accept === '.csv') await importCsv(file);
    else unlock(file);
  } catch (err) {
    notice(err.message);
  }
};
window.addEventListener('beforeunload', (e) => {
  if (dirty || (!demonstration && editor.open)) {
    e.preventDefault();
    e.returnValue = true;
  }
});
window.selltruDesk = {
  request,
  mount(callback) {
    refresh = callback;
    bar();
  },
};
