const form = document.querySelector('#listing-form');
const link = form.querySelector('#product-link');
const manual = form.querySelector('#manual');
const status = document.querySelector('#audit-status');
const result = document.querySelector('#audit-result');
const sample = document.querySelector('#sample');
const submit = form.querySelector('.url-box button');
const delivery = document.querySelector('#delivery');
const email = document.querySelector('#audit-email');
const firstStep = link.closest('.url-box');
const confirmation = document.querySelector('#confirmation');
const notice = document.querySelector('#audit-notice');

let teamReview = false;
function useTeamReview() {
  teamReview = true;
  document.querySelector('#audit .audit-card > .label').textContent = 'Free team review';
  document.querySelector('#audit-heading + p').textContent =
    'Send our team a US Amazon or Walmart product link. A specialist will follow up by email about your listing.';
  document.querySelector('label[for="audit-email"]').textContent = 'Where should our team reach you?';
  delivery.querySelector('.btn').textContent = 'Request review';
  if (!delivery.hidden)
    notice.textContent = 'Share your email and public listing link with SellTru for a personal follow-up.';
  useManual(false);
}

if (/^https?:$/.test(location.protocol) && !document.body.hasAttribute('data-preview')) {
  fetch('/.netlify/functions/listing-status', { signal: AbortSignal.timeout(4000) })
    .then(async (response) => {
      if (!response.ok || !delivery.hidden) return;
      const mode = await response.json();
      if (!delivery.hidden) return;
      if (mode.automated === false) useTeamReview();
      else if (mode.automated === true) {
        document.querySelector('#audit .audit-card > .label').textContent = 'Free AI listing audit';
        document.querySelector('#audit-heading + p').textContent =
          'Paste a US Amazon or Walmart product link. We’ll email you up to three specific ways to improve your listing.';
      }
    })
    .catch(() => {}); // A status failure must never submit an inquiry on the visitor’s behalf.
}

function publicProduct(input) {
  const path = input.split(/[?#]/)[0];
  const asin = path.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i);
  if (asin && /^(?:https?:\/\/)?(?:(?:www|m)\.)?amazon\.com\//i.test(path)) {
    return { marketplace: 'Amazon', listing: 'https://www.amazon.com/dp/' + asin[1].toUpperCase() };
  }
  const item = path.match(/\/ip\/(?:[^/]+\/)?([0-9]{4,18})\/?$/i);
  if (item) return { marketplace: 'Walmart', listing: 'https://www.walmart.com/ip/' + item[1] };
}

function emailStep(active) {
  firstStep.hidden = active;
  submit.disabled = active;
  submit.type = active ? 'button' : 'submit';
  delivery.hidden = !active;
  email.disabled = !active;
  delivery.querySelector('.btn').disabled = !active;
  notice.textContent = active
    ? 'OpenAI reviews the listing text. SellTru receives a copy of the audit and your email. The audit does not require a subscription.'
    : 'Free by email. No call or account login required.';
  if (active) {
    if (teamReview)
      notice.textContent = 'Share your email and public listing link with SellTru for a personal follow-up.';
    document.querySelector('#listing-summary').textContent = link.value.trim().split(/[?#]/)[0];
    email.focus();
  } else link.focus();
}

document.querySelector('#change-link').onclick = () => {
  clearReview();
  useManual(false);
  emailStep(false);
};
document.querySelector('#restart').onclick = () => {
  form.reset();
  form.hidden = false;
  useManual(false);
  emailStep(false);
  clearReview();
};
email.addEventListener('input', clearReview);

const messages = {
  email: 'Enter a valid email address for the report.',
  delivery: 'We couldn’t confirm the email. Check your inbox before trying again.',
  url: 'Use a full Amazon.com or Walmart.com product URL. For short links, open the product and copy the address from your browser.',
  copy: 'Add the product title and at least 60 characters of product features or description.',
  blocked:
    'The store didn’t share enough listing text. Paste the public title and product details above to continue.',
  unavailable: 'We couldn’t verify a report for this listing. Please try again later.',
  limit: 'Too many requests. Please wait a minute before trying again.',
};

function useManual(on) {
  manual.hidden = !on;
  manual.querySelectorAll('input,textarea').forEach((field) => {
    field.disabled = !on;
  });
  const send = delivery.querySelector('.btn');
  send.hidden = on;
  send.disabled = on;
  send.type = on ? 'button' : 'submit';
}

function clearReview() {
  result.hidden = true;
  confirmation.hidden = true;
  status.textContent = '';
}

manual.addEventListener('input', clearReview);
link.addEventListener('input', () => {
  clearReview();
  useManual(false);
  manual.querySelectorAll('input,textarea').forEach((field) => {
    field.value = '';
  });
});
document.querySelector('#retry-link').onclick = () => {
  useManual(false);
  status.textContent = '';
  link.focus();
};

function showReview(report) {
  const source = {
    sample: 'Sample audit · Fictional product',
  };
  document.querySelector('#audit-source').textContent = source[report.source];
  document.querySelector('#audit-product').textContent = report.title;
  const list = document.querySelector('#recommendations');
  list.replaceChildren();
  for (const finding of report.findings) {
    const item = document.createElement('li');
    for (const [tag, key] of [
      ['b', 'issue'],
      ['q', 'quote'],
      ['span', 'action'],
    ]) {
      const node = document.createElement(tag);
      node.textContent = finding[key];
      item.append(node);
    }
    list.append(item);
  }
  result.hidden = false;
  result.focus({ preventScroll: true });
  result.scrollIntoView({ block: 'start' });
}

sample.onclick = () => {
  status.textContent = '';
  showReview({
    source: 'sample',
    title: 'Trail Day Insulated Bottle, Blue',
    findings: [
      {
        quote: 'Trail Day Insulated Bottle, Blue',
        issue: 'Shoppers can’t tell which size they’re buying.',
        action:
          'Move the 24 oz capacity from the description into the title so shoppers can compare sizes in search results.',
      },
      {
        quote: 'Easy to clean',
        issue: 'The care instructions leave a common question unanswered.',
        action:
          'Specify whether the lid and bottle are dishwasher safe or require hand washing. Verify care instructions before publishing.',
      },
      {
        quote: 'Perfect for travel',
        issue: 'The travel claim would be stronger with a measurement.',
        action: 'Add the base diameter so buyers can check whether it fits their car’s cup holder.',
      },
    ],
  });
};

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (form.getAttribute('aria-busy') === 'true' || form.elements._gotcha.value) return;
  clearReview();
  if (delivery.hidden) {
    if (
      !/^(?:https?:\/\/)?(?:(?:www|m)\.)?(?:amazon\.com\/(?:[^/?#]+\/)?(?:dp|gp\/product|gp\/aw\/d)\/[a-z0-9]{10}|walmart\.com\/ip\/(?:[^/?#]+\/)?[0-9]{4,18})(?:[/?#]|$)/i.test(
        link.value.trim(),
      )
    ) {
      status.textContent = messages.url;
      return;
    }
    emailStep(true);
    return;
  }
  const payload = { url: link.value.trim(), email: email.value.trim() };
  if (form.querySelector('[name=field_notes]:checked')) payload.field_notes = 'notes-v1';
  const campaign = window.selltruLeadFields?.('complete');
  if (campaign?.utm_campaign) payload.utm_campaign = campaign.utm_campaign;
  if (campaign?.utm_source) payload.utm_source = campaign.utm_source;
  if (!manual.hidden) {
    payload.title = document.querySelector('#listing-title').value.trim();
    payload.details = document.querySelector('#listing-details').value.trim();
  }
  if (document.body.hasAttribute('data-preview') || !/^https?:$/.test(location.protocol)) {
    status.textContent =
      'This downloaded preview supports the sample audit only. Live reviews require the hosted site.';
    return;
  }
  const product = publicProduct(payload.url);
  if (!product) {
    status.textContent = messages.url;
    return;
  }
  const controls = [...form.elements, sample].filter((control) => !control.disabled);
  controls.forEach((control) => {
    control.disabled = true;
  });
  form.setAttribute('aria-busy', 'true');

  status.textContent = manual.hidden
    ? 'Reading the public listing and checking the copy…'
    : 'Reviewing your product copy…';
  let blocked = false;
  let offerReview = false;
  try {
    if (teamReview) {
      status.textContent = 'Sending your request to our team…';
      const response = await fetch('https://formspree.io/f/xlgakqbq', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          ...product,
          email: payload.email,
          field_notes: payload.field_notes,
          source: 'Homepage team listing review',
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok || !(await response.json()).ok) throw new Error('Submission unconfirmed');
      confirmation.querySelector('h3').textContent = 'Our team received your request.';
      confirmation.querySelector('p').textContent =
        'A marketplace specialist will follow up by email. You can also choose a time to review the listing together.';
      confirmation.querySelector('a').textContent = 'Book a strategy call';
      status.textContent = '';
      form.hidden = true;
      confirmation.hidden = false;
      confirmation.focus();
      window.gtag?.('event', 'generate_lead', {
        event_label: 'listing_team_review',
        marketplace: product.marketplace,
      });
      return;
    }
    const response = await fetch('/.netlify/functions/listing-audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(29000),
    });
    const report = await response.json().catch(() => ({}));
    if (!response.ok || report.queued !== true) {
      blocked = report.code === 'blocked';
      offerReview = ['offline', 'unavailable'].includes(report.code);
      if (offerReview) {
        status.textContent =
          'The AI audit is unavailable. Select Request review to ask a specialist to follow up instead.';
        return;
      }
      status.textContent =
        response.status === 429 ? messages.limit : messages[report.code] || messages.unavailable;
      return;
    }
    status.textContent = '';
    form.hidden = true;
    document.querySelector('#destination').textContent = payload.email;
    confirmation.hidden = false;
    confirmation.focus();
    window.gtag?.('event', 'listing_audit_queued', { marketplace: report.store });
  } catch {
    status.textContent = teamReview
      ? 'We couldn’t confirm your request. Try again or email contact@selltru.com.'
      : messages.unavailable;
  } finally {
    controls.forEach((control) => {
      control.disabled = false;
    });
    form.setAttribute('aria-busy', 'false');

    if (offerReview) useTeamReview();
    if (blocked) {
      useManual(true);
      document.querySelector('#listing-title').focus();
    }
  }
});
