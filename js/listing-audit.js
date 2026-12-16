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

function emailStep(active) {
  firstStep.hidden = active;
  submit.disabled = active;
  submit.type = active ? 'button' : 'submit';
  delivery.hidden = !active;
  email.disabled = !active;
  delivery.querySelector('.btn').disabled = !active;
  notice.textContent = active
    ? 'OpenAI reviews the listing text. SellTru receives a copy of the audit and your email. No newsletter signup.'
    : 'Free by email. No call or account login required.';
  if (active) {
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
  offline: 'Live audits are unavailable right now. You can view the sample or book a free call.',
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
  if (form.getAttribute('aria-busy') === 'true') return;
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
  if (!manual.hidden) {
    payload.title = document.querySelector('#listing-title').value.trim();
    payload.details = document.querySelector('#listing-details').value.trim();
  }
  if (document.body.hasAttribute('data-preview') || !/^https?:$/.test(location.protocol)) {
    status.textContent =
      'This downloaded preview supports the sample audit only. Live reviews require the hosted site.';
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
  try {
    const response = await fetch('/.netlify/functions/listing-audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(29000),
    });
    const report = await response.json().catch(() => ({}));
    if (!response.ok || report.queued !== true) {
      blocked = report.code === 'blocked';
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
    status.textContent = messages.unavailable;
  } finally {
    controls.forEach((control) => {
      control.disabled = false;
    });
    form.setAttribute('aria-busy', 'false');

    if (blocked) {
      useManual(true);
      document.querySelector('#listing-title').focus();
    }
  }
});
