// Audit applications use the same fields in the inline form and the modal.
(() => {
  const dialog = document.getElementById('audit-modal');
  if (dialog && typeof dialog.showModal === 'function') {
    const trigger = document.querySelector('[data-open-review]');
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      dialog.showModal();
      dialog.querySelector('.active input')?.focus();
    });
    dialog.querySelector('.cv-close').onclick = () => dialog.close();
    dialog.onclick = (event) => {
      if (event.target === dialog) dialog.close();
    };
  }

  const budgetReview = new URLSearchParams(location.search).get('focus') === 'ad-budget';
  let submitting = false;
  for (const card of document.querySelectorAll('[data-review]')) {
    const key = card.dataset.review;
    const find = (suffix) => document.getElementById(key + '-' + suffix);
    const form = find('form');
    if (budgetReview && !form.elements.priority.value) form.elements.priority.value = 'Improve ad profit';
    const steps = [find('step-1'), find('step-2')];
    const submit = find('submit-btn');
    const back = find('back-btn');
    const error = find('error');
    const initial = submit.textContent;
    const validate = (step) => {
      for (const input of step.querySelectorAll('input, select')) {
        if (input.tagName === 'INPUT') input.value = input.value.trim();
        if (!input.reportValidity()) return false;
      }
      return true;
    };
    const show = (step) => {
      error.textContent = '';
      steps.forEach((panel, i) => panel.classList.toggle('active', i === step));
      find('step-label').textContent = step
        ? 'Step 2 of 2 · Your brand'
        : 'Step 1 of 2 · Contact details';
      steps[step].querySelector('input').focus();
    };
    find('next-btn').onclick = () => {
      if (validate(steps[0])) show(1);
    };
    back.onclick = () => show(0);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submitting || submit.disabled) return;
      if (steps[0].classList.contains('active')) {
        find('next-btn').click();
        return;
      }
      if (!validate(steps[1])) return;
      const data = Object.fromEntries(new FormData(form));
      if (data._gotcha) return;
      data.source = budgetReview ? 'Homepage ad budget review' : 'Free account review';
      submitting = submit.disabled = back.disabled = true;
      submit.textContent = 'Sending…';
      error.textContent = '';
      try {
        const result = await fetch('https://formspree.io/f/xlgakqbq', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(15000),
        });
        if (!result.ok) throw new Error('Request failed');
      } catch {
        submit.textContent = initial;
        submitting = submit.disabled = back.disabled = false;
        error.textContent = 'We couldn’t confirm your request. Try again or email contact@selltru.com.';
        return;
      }
      // Pass a topic, never contact information, to the preparation sheet.
      const priority =
        data.priority === 'Switch agencies'
          ? 'transition'
          : data.priority === 'Expand to Walmart' || (!data.priority && data.marketplace === 'walmart')
            ? 'walmart'
            : 'profit';
      try {
        sessionStorage.setItem('selltru_call_priority', priority);
      } catch {}
      // Both entry points represent the same request. Show one result and prevent duplicate leads.
      for (const panel of document.querySelectorAll('[data-review]')) {
        panel.querySelector('form').hidden = true;
        panel.querySelector('[id$="-success"]').hidden = false;
      }
      find('success').focus();
      window.gtag?.('event', 'generate_lead', {
        event_category: 'conversion',
        event_label: key === 'lp' ? 'lp_inline_form' : 'free_audit_modal',
      });
      window.oaiq?.('measure', 'registration_completed', { type: 'customer_action' });
    });
  }

  // Keep a direct Calendly link available if embedded booking is unavailable.
  const calendar = document.getElementById('cv-calendar');
  if (!calendar) return;
  const picker = document.querySelector('.cv-pick');
  const options = [...picker.querySelectorAll('button')];
  const copy = document.getElementById('cv-copy');
  const copyStatus = document.getElementById('cv-copy-status');
  let selection;
  const choose = (active) => {
    copyStatus.textContent = '';
    for (const button of options) {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-pressed', String(active === button));
      panel.hidden = active !== button;
      if (active === button) selection = panel;
    }
  };
  let priority;
  try {
    priority = sessionStorage.getItem('selltru_call_priority');
    sessionStorage.removeItem('selltru_call_priority');
  } catch {}
  choose(
    options.find((button) => button.getAttribute('aria-controls') === 'cv-' + priority) || options[0],
  );
  options.forEach((button) => button.addEventListener('click', () => choose(button)));
  picker.hidden = false;
  copy.parentElement.hidden = !navigator.clipboard?.writeText;
  copy.onclick = async () => {
    const panel = selection;
    const summary = [
      'SellTru marketplace review · 30 minutes',
      panel.querySelector('h3').textContent,
      ...Array.from(
        panel.querySelectorAll('dt'),
        (field) => field.textContent + ' — ' + field.nextElementSibling.textContent,
      ),
      panel.querySelector('a').href,
    ].join('\n\n');
    try {
      await navigator.clipboard.writeText(summary);
      if (panel === selection) copyStatus.textContent = 'Copied to clipboard.';
    } catch {
      if (panel === selection) copyStatus.textContent = 'Select the agenda text above to copy it.';
    }
  };

  const dock = document.getElementById('cv-dock');
  const heading = document.getElementById('cv-book-heading');
  const loading = document.getElementById('cv-loading');
  const widget = document.getElementById('cv-widget');
  calendar.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (dock.hidden) {
      const schedule = new URL(calendar.href);
      schedule.searchParams.set('embed_domain', location.hostname);
      schedule.searchParams.set('embed_type', 'Inline');
      const frame = document.createElement('iframe');
      frame.title = 'Book a 30-minute SellTru review';
      frame.src = schedule.href;
      const timeout = setTimeout(() => {
        loading.textContent = 'Calendar still blank? Use either option below.';
        widget.classList.add('cv-waiting');
      }, 10000);
      const onBooking = (event) => {
        if (event.origin !== schedule.origin || event.source !== frame.contentWindow) return;
        const type = event.data?.event;
        if (
          ![
            'calendly.event_type_viewed',
            'calendly.date_and_time_selected',
            'calendly.event_scheduled',
          ].includes(type)
        )
          return;
        clearTimeout(timeout);
        widget.classList.remove('cv-waiting');
        loading.hidden = true;
        if (type !== 'calendly.event_scheduled') return;
        window.removeEventListener('message', onBooking);
        document.getElementById('cv-backup').hidden = true;
        document.getElementById('cv-status').textContent =
          'Your review is booked. Check your email for the invitation and meeting details.';
        document.querySelector('.cv-success').lastChild.textContent = 'Review booked';
        document.querySelector('.cv-confirm h1').textContent = 'See you on the call.';
        calendar.hidden = true;
        heading.textContent = 'Your review is booked';
        window.gtag?.('event', 'review_booked', { event_label: 'audit_thanks_inline' });
      };
      window.addEventListener('message', onBooking);
      widget.append(frame);
      dock.hidden = false;
      calendar.setAttribute('aria-expanded', 'true');
      window.gtag?.('event', 'review_calendar_opened', { event_label: 'audit_thanks_inline' });
    }
    heading.focus({ preventScroll: true });
    dock.scrollIntoView({ block: 'start' });
  });
  if (location.hash === '#cv-dock') calendar.click();
})();
