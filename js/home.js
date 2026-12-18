const menu = document.querySelector('#menu'),
  nav = document.querySelector('nav');
function toggle(open) {
  nav.classList.toggle('open', open);
  if (open) nav.querySelector('a')?.focus();
  menu.setAttribute('aria-expanded', String(open));
}
document.addEventListener('focusin', (event) => {
  if (!menu.contains(event.target) && !nav.contains(event.target)) toggle(false);
});
menu.onclick = () => toggle(!nav.classList.contains('open'));
nav.onclick = () => toggle(false);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggle(false);
    menu.focus();
  }
});
const topicLink = document.querySelector('.topic-link');
const topics = { ads: 'ad spend', listing: 'listing conversion', stock: 'inventory' };
const proof = document.querySelector('#proof');
document.querySelectorAll('#results .switch button, .decisions button').forEach(
  (button) =>
    (button.onclick = () => {
      if (topics[button.getAttribute('aria-controls')]) {
        const key = button.getAttribute('aria-controls');
        topicLink.firstChild.textContent = 'Discuss ' + topics[key] + ' with our team ';
        topicLink.href = topicLink.href.replace(/utm_content=[^&]+/, 'utm_content=home-' + key);
      }
      button.parentElement.querySelectorAll('button').forEach((item) => {
        item.setAttribute('aria-pressed', String(item === button));
        document.getElementById(item.getAttribute('aria-controls')).hidden = item !== button;
      });
    }),
);
document.querySelectorAll('.report,[data-evidence]').forEach(
  (button) =>
    (button.onclick = () => {
      const key = button.dataset.evidence || button.parentElement.id;
      const review = key === 'review';
      const title = review
        ? 'Client feedback'
        : key === 'amz'
          ? 'Amazon Seller Central'
          : 'Walmart Seller Center';
      proof.classList.toggle('feedback', review);
      proof.setAttribute('aria-label', title);
      proof.querySelector('#evidence-title').textContent = title;
      proof.querySelector('img').src = review
        ? '/img/proof/sp.webp'
        : document.querySelector('#' + key + ' .report img').src;
      proof.querySelector('img').alt = review
        ? 'Original client message about Sponsored Products campaigns'
        : title + ' sales report';
      proof.showModal();
      proof.scrollTop = 0;
    }),
);

const calculator = document.querySelector('#calculator');
const fields = calculator.querySelector('#fields');
const answer = calculator.querySelector('output');
const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});
const scenarios = {
  ads: {
    question: 'Are your ads above break-even?',
    fields: [
      ['Ad spend ($)', 1000, 0.01],
      ['Sales attributed to those ads ($)', 3200, 0],
      ['Margin after costs, before ads (%)', 35, 0.01, 100],
    ],
    result: ([spend, sales, margin]) => {
      const contribution = (sales * margin) / 100 - spend;
      return [
        currency.format(contribution) + ' after ad spend',
        'Your return on ad spend is ' +
          (sales / spend).toFixed(2) +
          '×. At this margin, break-even is ' +
          (100 / margin).toFixed(2) +
          '×. This estimate excludes overhead and assumes all attributed sales came from the ads.',
      ];
    },
  },
  listing: {
    question: 'What could a conversion lift mean?',
    fields: [
      ['Monthly visits', 1000, 1],
      ['Current conversion rate (%)', 8, 0, 100],
      ['Target conversion rate (%)', 12, 0, 100],
    ],
    result: ([visits, rate, target]) => {
      const extra = Math.round((visits * (target - rate)) / 100);
      return [
        Math.abs(extra) + (extra < 0 ? ' fewer' : ' extra') + ' orders per month',
        'This scenario holds traffic steady and changes conversion from ' +
          rate +
          '% to ' +
          target +
          '%. Actual sales may vary.',
      ];
    },
  },
  stock: {
    question: 'Will your stock last until delivery?',
    fields: [
      ['Units available', 200, 0],
      ['Average units sold per day', 40, 0.01],
      ['Days until stock is available again', 12, 0],
    ],
    result: ([units, pace, wait]) => {
      const cover = units / pace,
        gap = wait - cover;
      return [
        cover.toFixed(1) + ' days of stock',
        gap > 0
          ? 'At this pace, the estimated gap before restock is ' +
            gap.toFixed(1) +
            ' days. Check delivery timing before increasing ad spend.'
          : 'You have about ' + Math.abs(gap).toFixed(1) + ' days of buffer if demand stays steady.',
      ];
    },
  },
};
function calculate() {
  const inputs = [...fields.querySelectorAll('input')];
  if (inputs.some((el) => !el.validity.valid)) {
    answer.textContent = 'Enter a value in each field within the allowed range.';
    return;
  }
  const [headline, detail] = scenarios[calculator.dataset.key].result(
    inputs.map((el) => el.valueAsNumber),
  );
  const strong = document.createElement('b');
  strong.textContent = headline;
  answer.replaceChildren(strong, document.createTextNode(detail));
}
fields.oninput = calculate;
calculator.onclose = () => {
  calculator.querySelector('a').removeAttribute('href');
  fields.replaceChildren();
  answer.replaceChildren();
};
document.querySelector('#try').onclick = () => {
  const key = document.querySelector('.examples article:not([hidden])').id;
  const scenario = scenarios[key];
  calculator.dataset.key = key;
  calculator.querySelector('h3').textContent = scenario.question;
  calculator.querySelector('a').href = topicLink.href.replace('home-', 'calculator-');
  fields.replaceChildren();
  for (const [title, value, min, max = 1000000000] of scenario.fields) {
    const label = document.createElement('label');
    label.textContent = title;
    const input = document.createElement('input');
    Object.assign(input, {
      type: 'number',
      step: 'any',
      required: true,
      min,
      max,
      value,
      inputMode: 'decimal',
      autocomplete: 'off',
    });
    label.append(input);
    fields.append(label);
  }
  calculate();
  calculator.showModal();
  calculator.scrollTop = 0;
};
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.querySelector('.dismiss').onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  };
});

document.addEventListener('click', (event) => {
  const booking = event.target.closest('a[href^="https://calendly.com/"]');
  if (booking)
    window.gtag?.('event', 'cta_click', {
      event_label: new URL(booking.href).searchParams.get('utm_content'),
    });
});

// Match the weekly limits in the sample review. No account inputs leave the page.
const budgetDemo = document.getElementById('budget-test');
if (budgetDemo) {
  const get = (id) => budgetDemo.querySelector('#mix-' + id);
  const margin = get('margin');
  const days = get('days');
  const reset = get('reset');
  function decide() {
    const lowMargin = margin.valueAsNumber < 17;
    const lowStock = days.valueAsNumber < 21;
    const pause = lowMargin || lowStock;
    const reason = lowMargin && lowStock ? 'margin and stock' : lowMargin ? 'margin' : 'stock';
    const percent = margin.valueAsNumber.toFixed(1) + '%';
    const cover = days.value + (days.value === '1' ? ' day' : ' days');
    get('percent').textContent = percent;
    get('stock').textContent = cover;
    margin.setAttribute('aria-valuetext', percent);
    days.setAttribute('aria-valuetext', cover);
    get('values').textContent = pause ? '$57K / $14K' : '$56K / $15K';
    get('fill').style.width = ((pause ? 57 : 56) / 71) * 100 + '%';
    const action = pause ? 'Hold the budget until ' + reason + (lowStock && lowMargin ? ' recover' : ' recovers')
      : 'Test $1,000 on Walmart this week';
    if (get('action').textContent !== action) get('action').textContent = action;
    budgetDemo.classList.toggle('paused', pause);
  }
  margin.oninput = days.oninput = decide;
  reset.onclick = () => {
    margin.value = margin.defaultValue;
    days.value = days.defaultValue;
    decide();
  };
  decide();
  get('controls').hidden = reset.hidden = false;
}
