import { createHmac, timingSafeEqual } from 'node:crypto';
import { trackFor, message } from './sequence.mjs';
const day = 86400000;
const validEmail = (e) =>
  typeof e === 'string' && e.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e);
const clean = (v) => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
export const equal = (a, b) =>
  Boolean(
    a &&
    b &&
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b)),
  );
// Functions v2 passes this trusted metadata separately from environment variables.
// A deploy preview can share a site's Blobs namespace with live data.
export function productionEnvironment(env, context) {
  if (
    context?.deploy?.published !== true ||
    context.deploy.context !== 'production' ||
    (env.CONTEXT != null && env.CONTEXT !== 'production') ||
    !(env.PIPELINE_SECRET?.length >= 32)
  )
    return null;
  const runtime = { CONTEXT: 'production', PIPELINE_SECRET: env.PIPELINE_SECRET };
  for (const name of [
    'FORMSPREE_HOOK_KEY',
    'PIPELINE_ADMIN',
    'CALENDLY_SIGNING_KEY',
    'RESEND_WEBHOOK_SECRET',
    'RESEND_API_KEY',
    'FIELD_NOTES_LIVE',
  ]) {
    if (name === 'FIELD_NOTES_LIVE' || env[name]?.length >= (name === 'PIPELINE_ADMIN' ? 32 : 24))
      runtime[name] = env[name];
  }
  return runtime;
}
export function ready(env) {
  return (
    env.CONTEXT === 'production' &&
    env.FIELD_NOTES_LIVE === 'yes' &&
    [
      'PIPELINE_SECRET',
      'PIPELINE_ADMIN',
      'FORMSPREE_HOOK_KEY',
      'RESEND_WEBHOOK_SECRET',
      'CALENDLY_SIGNING_KEY',
      'RESEND_API_KEY',
    ].every((key) => env[key]?.length >= 24)
  );
}
export const stages = ['new', 'contacted', 'booked', 'proposal', 'won', 'lost', 'churned'];
const onboardingSteps = ['kickoff', 'access', 'baseline', 'plan'];
const textLimits = new Map([
  ['owner', 120],
  ['company', 120],
  ['priority', 120],
  ['marketplace', 120],
  ['nextAction', 240],
  ['reviewNotes', 2000],
]);
export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function nextMonth(now) {
  const date = new Date(now);
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 0));
  end.setUTCDate(Math.min(end.getUTCDate(), date.getUTCDate()));
  return end.toISOString().slice(0, 10);
}
export function editable(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length)
    throw new InputError('Specify at least one field.');
  const fields = {};
  for (const [name, value] of Object.entries(patch)) {
    if (textLimits.has(name)) {
      const forbidden = name === 'reviewNotes' ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/ : /[\x00-\x1f\x7f]/;
      if (typeof value !== 'string' || value.length > textLimits.get(name) || forbidden.test(value))
        throw new InputError('Check the text in ' + name + '.');
      fields[name] = value.trim();
    } else if (['followUp', 'reviewDate', 'renewalDate'].includes(name)) {
      if (
        value !== '' &&
        (typeof value !== 'string' ||
          !/^[2-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
          !Number.isFinite(Date.parse(value)) ||
          new Date(value).toISOString().slice(0, 10) !== value)
      )
        throw new InputError('Choose a valid calendar date.');
      fields[name] = value;
    } else if (['proposal', 'mrr'].includes(name)) {
      if (!Number.isSafeInteger(value) || value < 0 || value > 99999999)
        throw new InputError('Amounts must be whole dollars from 0 to 99,999,999.');
      fields[name] = value;
    } else if (name === 'resolveCancellation' && value === true) fields.cancellationReview = 0;
    else if (name === 'stage' && stages.includes(value)) fields.stage = value;
    else if (
      name === 'onboarding' &&
      Array.isArray(value) &&
      value.length <= onboardingSteps.length &&
      value.every((item) => onboardingSteps.includes(item))
    )
      fields.onboarding = [...new Set(value)];
    else if (name === 'completeReview' && typeof value === 'boolean') fields.completeReview = value;
    else throw new InputError('Unknown field or invalid value.');
  }
  return fields;
}
export function updateRecord(old, email, fields, now, source) {
  const { completeReview, ...changes } = fields;
  const d = { email, source, created: now, ...old, ...changes, updated: now };
  const stage = d.stage ?? 'new';
  if (stage === 'churned' && !['won', 'churned'].includes(old?.stage))
    throw new InputError('Only a signed client can be marked churned.');
  if (stage === 'won' && !(d.mrr > 0)) throw new InputError('Enter the signed monthly retainer.');
  d.stage = stage;
  if (d.cancellationReview && stage !== 'contacted') d.cancellationReview = 0;
  if (stage !== 'won') d.mrr = 0;
  if (stage !== 'new' || d.blocked) d.flow = null;
  // Returning a past contact to the prospect queue must never restart a sequence.
  if (old?.flow?.opted != null) d.fieldNotesOpted = old.flow.opted;
  if (!d.history)
    d.history = old?.stage ? [{ stage: old.stage, at: old.updated ?? old.created, mrr: old.mrr ?? 0 }] : [];
  if (old?.stage !== stage || (old?.mrr ?? 0) !== d.mrr) {
    d.history = [...d.history, { stage, at: now, mrr: d.mrr }];
  }
  if (stage === 'won' && old?.stage !== 'won') {
    d.onboarding ??= [];
    d.reviewDate ||= nextMonth(now);
    d.nextAction ||= 'Schedule kickoff';
  }
  if (completeReview) {
    if (stage !== 'won' || !d.reviewNotes)
      throw new InputError('Add review notes for a signed client before completing a review.');
    d.reviewHistory = [...(d.reviewHistory || []), { at: now, notes: d.reviewNotes }];
    d.reviewDate = nextMonth(now);
    d.reviewNotes = '';
  }
  return d;
}
export function signed(body, header, key, now = Date.now()) {
  if (!key || !header) return false;
  const parts = header.split(',').map((s) => s.trim());
  const t = parts.find((s) => s.startsWith('t='))?.slice(2);
  if (!/^\d+$/.test(t) || Math.abs(now - Number(t) * 1000) > 300000) return false;
  const sig = createHmac('sha256', key)
    .update(t + '.' + body)
    .digest('hex');
  return parts.some((s) => s.startsWith('v1=') && equal(sig, s.slice(3)));
}
export function pipeline(store, secret, clock = Date.now) {
  const sign = (s) => createHmac('sha256', secret).update(s).digest('hex');
  const keyFor = (email) => {
    const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!validEmail(e)) throw new InputError('Enter a valid email address.');
    return sign('lead:' + e);
  };
  async function change(id, fn) {
    for (let n = 0; n < 5; n++) {
      const old = await store.getWithMetadata(id, { type: 'json' });
      const value = fn(old?.data);
      if (!value) return null;
      if (old && old.etag == null) throw new Error('Missing storage version');
      value.version = (old?.data.version ?? 0) + 1;
      const result = await store.setJSON(id, value, old ? { onlyIfMatch: old.etag } : { onlyIfNew: true });
      if (result.modified) return value;
    }
    throw new InputError('Concurrent update. Refresh and try again.', 409);
  }
  function receive(data) {
    if (
      data.lead_stage === 'partial' ||
      data.submission_type === 'partial' ||
      data._gotcha ||
      !validEmail(data.email?.trim?.())
    )
      return;
    const id = keyFor(data.email);
    return change(id, (old) => {
      if (old?.blocked || (old && !['new', 'booked', 'contacted'].includes(old.stage))) return;
      // Calendly and Formspree can arrive in either order. Fill only missing details,
      // never undo team edits, and never enroll a booked or contacted person.
      let changed = !old;
      const now = clock();
      const d = old || {
        email: data.email.trim().toLowerCase(),
        stage: 'new',
        history: [{ stage: 'new', at: now, mrr: 0 }],
        created: now,
        source: clean(data.source) || 'Account review',
        campaign: clean(data.utm_campaign),
        channel: clean(data.utm_source),
      };
      const details = ['company', 'adspend', 'revenue', 'priority', 'marketplace'];
      for (const k of details) {
        const value = clean(data[k]);
        if (!d[k] && value) {
          d[k] = value;
          changed = true;
        }
      }
      if (old?.source === 'Calendly' && !old.inquirySource) {
        d.inquirySource = clean(data.source) || 'Account review';
        d.campaign ||= clean(data.utm_campaign);
        d.channel ||= clean(data.utm_source);
        changed = true;
      }
      if (d.stage === 'new' && !d.flow && d.fieldNotesOpted == null && data.field_notes === 'notes-v1') {
        changed = true;
        d.fieldNotesOpted = now;
        d.flow = { track: trackFor(data), opted: now, step: 0, due: now };
      }
      return changed ? d : null;
    });
  }
  function save(email, version, patch) {
    const id = keyFor(email);
    if (!Number.isSafeInteger(version) || version < 0) throw new InputError('Supply the record version.');
    const fields = editable(patch);
    return change(id, (old) => {
      // Suppression-only records do not appear in reports. Preserve them on manual intake.
      const current = old?.email ? (old.version ?? 0) : 0;
      if (version !== current) throw new InputError('This record changed. Refresh before saving.', 409);
      return updateRecord(old, email.trim().toLowerCase(), fields, clock(), 'Team');
    });
  }
  function setStage(email, stage, mrr) {
    if (stage === 'new') throw new InputError('Invalid stage.');
    const fields = editable(stage === 'won' ? { stage, mrr } : { stage });
    return change(keyFor(email), (old) => {
      if (stage === 'booked' && old?.stage && !['new', 'contacted'].includes(old.stage)) return;
      return updateRecord(
        old,
        email.trim().toLowerCase(),
        fields,
        clock(),
        stage === 'booked' ? 'Calendly' : 'Team',
      );
    });
  }
  // Only signed Calendly events enter here. Keep opaque IDs so reordered
  // cancellations cannot reopen a meeting or cancel a different invitation.
  function meeting(kind, payload) {
    const canceled = kind === 'invitee.canceled';
    if (!canceled && kind !== 'invitee.created') return;
    const { email, uri } = payload || {};
    if (typeof uri !== 'string' || !uri.trim())
      return canceled ? undefined : setStage(email, 'booked');
    const key = sign('invitee:' + uri);
    return change(keyFor(email), (old) => {
      if (old?.stage && !['new', 'contacted', 'booked'].includes(old.stage)) return;
      const meetings = old?.meetings || [];
      const existing = meetings.find((m) => m.key === key);
      if (existing && (existing.canceled || !canceled)) return;
      const now = clock();
      const start = Date.parse(payload.scheduled_event?.start_time);
      const item = { key, canceled, start: Number.isFinite(start) ? start : existing?.start || 0 };
      const recent = [...meetings.filter((m) => m.key !== key), item].slice(-32);
      if (canceled && !existing && old?.stage === 'booked')
        return { ...old, meetings: recent };
      if (canceled && existing && old.stage !== 'booked')
        return { ...old, meetings: recent };
      const another = recent.some((m) => !m.canceled && (!m.start || m.start > now));
      const rescheduling = payload.rescheduled === true || !!payload.new_invitee;
      const review = canceled && !another && !rescheduling;
      const d = updateRecord(old, email.trim().toLowerCase(),
        { stage: review ? 'contacted' : 'booked' }, now, 'Calendly');
      d.meetings = recent;
      d.cancellationReview = review ? now : 0;
      return d;
    });
  }
  function block(id) {
    return change(id, (d) => ({ ...d, blocked: true, flow: null }));
  }
  function confirm(id) {
    return change(id, (d) => {
      if (!d?.flow || d.flow.step !== 0 || d.blocked || d.stage !== 'new' || clock() - d.flow.opted > 7 * day)
        return;
      return {
        ...d,
        flow: { ...d.flow, confirmed: clock(), step: 1, due: clock() + day, lease: 0, firstTry: 0 },
      };
    });
  }
  async function deliver(id, send) {
    const eligible = (d) =>
      d?.stage === 'new' &&
      !d.blocked &&
      d.flow &&
      d.flow.due !== null &&
      d.flow.due <= clock() &&
      (!d.flow.step || d.flow.confirmed);
    const claim = await change(id, (d) => {
      if (!eligible(d) || d.flow.lease > clock()) return;
      const f = d.flow;
      if (clock() - f.due > 2 * day || (f.firstTry && clock() - f.firstTry > 23 * 3600000)) {
        return { ...d, flow: { ...f, due: null, paused: true } };
      }
      return { ...d, flow: { ...f, lease: clock() + 300000, firstTry: f.firstTry || clock() } };
    });
    if (!eligible(claim)) return;
    const { track, step, lease } = claim.flow;
    const fresh = await store.get(id, { type: 'json' });
    if (!eligible(fresh) || fresh.flow.lease !== lease || fresh.flow.step !== step) return;
    await send(claim.email, message(track, step, id, sign), 'notes-' + id + '-' + step);
    await change(id, (d) => {
      if (!eligible(d) || d.flow.lease !== lease || d.flow.step !== step) return;
      const due = step === 1 ? clock() + 3 * day : step === 2 ? clock() + 6 * day : null;
      return {
        ...d,
        flow: {
          ...d.flow,
          step: step && step < 3 ? step + 1 : step,
          due,
          lease: 0,
          firstTry: 0,
          lastSent: clock(),
        },
      };
    });
  }
  return { sign, receive, setStage, meeting, save, confirm, block, keyFor, deliver };
}
