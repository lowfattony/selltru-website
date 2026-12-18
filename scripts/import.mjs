import { readFile, realpath, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { relative, sep, isAbsolute } from 'node:path';
import { parse } from 'csv-parse/sync';

const heading = (s) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const field = (value) =>
  value
    .replace(/[\u0000-\u001F\u007F\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .trim()
    .slice(0, 120);

// Import only explicit contact fields. Never infer permission, enrollment, revenue won or deal stage.
export function formspreeRows(csv) {
  let table;
  try {
    table = parse(csv, { bom: true, skip_empty_lines: true, max_record_size: 128000 });
  } catch {
    throw new Error(
      'Could not read the CSV. Export a comma-separated file with a header and matching columns.',
    );
  }
  const headers = (table.shift() || []).map(heading);
  const emails = headers.reduce(
    (matches, key, i) => (['email', 'emailaddress', 'workemail'].includes(key) ? [...matches, i] : matches),
    [],
  );
  if (emails.length !== 1) throw new Error('The CSV must include one email column.');
  const contacts = new Map();
  for (const cells of table) {
    const get = (...keys) => keys.map((key) => field(cells[headers.indexOf(key)] || '')).find(Boolean) || '';
    const email = cells[emails[0]].trim().toLowerCase();
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || email.length > 254) continue;
    if (
      ['leadstage', 'submissiontype', 'status'].some((k) =>
        ['partial', 'spam', 'deleted', 'incomplete'].includes(get(k).toLowerCase()),
      )
    )
      continue;
    if (get('gotcha') || ['true', '1', 'yes'].includes(get('spam', 'isspam').toLowerCase())) continue;
    const date = get('submittedat', 'createdat', 'submissiondate', 'date', 'timestamp');
    const timestamp = Date.parse(date);
    const record = {
      email,
      company: get('company', 'brand', 'brandname', 'companyname'),
      priority: get('priority'),
      marketplace: get('marketplace'),
      adspend: get('adspend', 'monthlyadspend'),
      revenue: get('revenue', 'annualrevenue'),
      source: get('source') || 'Formspree import',
      utm_source: get('utmsource'),
      utm_campaign: get('utmcampaign'),
    };
    if (Number.isFinite(timestamp) && timestamp >= Date.UTC(2000, 0, 1) && timestamp <= Date.now())
      record.created = timestamp;
    const existing = contacts.get(email);
    if (!existing) {
      contacts.set(email, record);
      continue;
    }
    const [first, last] =
      (existing.created ?? Infinity) <= (record.created ?? Infinity)
        ? [existing, record]
        : [record, existing];
    for (const key of ['company', 'priority', 'marketplace', 'adspend', 'revenue'])
      first[key] = last[key] || first[key];
    contacts.set(email, first);
  }
  return [...contacts.values()];
}
export async function importRecords(filePath) {
  const path = await realpath(filePath);
  const root = await realpath(fileURLToPath(new URL('..', import.meta.url)));
  const location = relative(root, path);
  if (!location.startsWith('..' + sep) && !isAbsolute(location))
    throw new Error('Keep your Formspree CSV outside the site repository.');
  const info = await stat(path);
  if (!info.isFile() || info.size > 10 * 1024 * 1024 || !path.toLowerCase().endsWith('.csv'))
    throw new Error('Use a CSV file of at most 10 MB.');
  return formspreeRows(await readFile(path, 'utf8'));
}
