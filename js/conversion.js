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

  let submitting = false;
  for (const card of document.querySelectorAll('[data-review]')) {
    const key = card.dataset.review;
    const find = (suffix) => document.getElementById(key + '-' + suffix);
    const form = find('form');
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
      data.source = 'Free account review';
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
  calendar.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const dock = document.getElementById('cv-dock');
    if (dock.hidden) {
      const schedule = new URL(calendar.href);
      schedule.searchParams.set('embed_domain', location.hostname);
      schedule.searchParams.set('embed_type', 'Inline');
      const frame = document.createElement('iframe');
      frame.title = 'Book a 30-minute SellTru review';
      frame.src = schedule.href;
      document.getElementById('cv-widget').append(frame);
      dock.hidden = false;
    }
    document.getElementById('cv-book-heading').focus({ preventScroll: true });
    dock.scrollIntoView({ block: 'start' });
  });
  if (location.hash === '#cv-dock') calendar.click();
})();
