document.addEventListener('DOMContentLoaded', () => {
  const s = new IntersectionObserver(
    (e) => {
      e.forEach((e) => {
        e.isIntersecting && (e.target.classList.add('revealed'), s.unobserve(e.target));
      });
    },
    { threshold: 0, rootMargin: '0px 0px 120px 0px' },
  );
  {
    const h = [...document.querySelectorAll('.reveal')],
      v = h.map((e) => {
        const t = e.getBoundingClientRect();
        return t.top < window.innerHeight && t.bottom > 0;
      });
    h.forEach((e, i) => {
      if (v[i]) {
        e.style.transition = 'none';
        e.classList.add('revealed');
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            e.style.transition = '';
          }),
        );
      } else {
        s.observe(e);
      }
    });
  }
  // The account review modal has its own validation and submit handler in components.js.
  function connectForm(selector, source, eventLabel, redirect) {
    const form = document.querySelector(selector);
    if (!form) return;
    const button = form.querySelector('button[type="submit"]');
    const originalLabel = button.textContent;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    button.after(status);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button.disabled || !form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      if (data._gotcha) return;
      data.source = source;
      button.disabled = true;
      button.textContent = 'Sending…';
      status.textContent = '';
      try {
        const result = await fetch('https://formspree.io/f/xlgakqbq', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data),
        });
        if (!result.ok) throw new Error('Form submission rejected');
      } catch {
        button.disabled = false;
        button.textContent = originalLabel;
        status.textContent = 'We couldn’t confirm your request. Try again or email contact@selltru.com.';
        return;
      }
      button.textContent = 'Request received';
      status.textContent = 'Thank you. Our team will follow up by email.';
      window.gtag?.('event', 'generate_lead', { event_category: 'conversion', event_label: eventLabel });
      window.oaiq?.('measure', 'registration_completed', { type: 'customer_action' });
      if (redirect) {
        const priority = {
          'Improve ad profit': 'profit',
          'Expand to Walmart': 'walmart',
          'Switch agencies': 'transition',
        }[data.priority];
        try {
          if (priority) sessionStorage.setItem('selltru_call_priority', priority);
          else sessionStorage.removeItem('selltru_call_priority');
        } catch { /* The standard booking page works without storage. */ }
        setTimeout(() => location.assign('/audit-thanks'), 800);
      } else form.reset();
    });
  }
  connectForm('#plan-form', '90-day strategy review', 'growth_plan_request', true);
  connectForm('#about-contact-form', 'Contact our team', 'audit_request_form', true);
  connectForm('.lm-audit-form', 'Amazon checklist', 'lead_magnet_form', false);

  document.querySelectorAll('.faq-q').forEach((question) => {
    const item = question.closest('.faq-item');
    if (!item) return;
    question.setAttribute('aria-expanded', String(item.classList.contains('open')));
    if (question.tagName !== 'BUTTON') {
      question.setAttribute('role', 'button');
      question.tabIndex = 0;
      question.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          question.click();
        }
      });
    }
    question.addEventListener('click', () => {
      const open = !item.classList.contains('open');
      item.parentElement.querySelectorAll('.faq-item.open').forEach((other) => {
        other.classList.remove('open');
        other.querySelector('.faq-q')?.setAttribute('aria-expanded', 'false');
      });
      item.classList.toggle('open', open);
      question.setAttribute('aria-expanded', String(open));
    });
  });

  // GA4: track audit CTA button clicks
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && (a.href || '').indexOf('contact-form') !== -1) {
      window.gtag &&
        gtag('event', 'cta_click', { event_category: 'engagement', event_label: 'audit_cta' });
    }
  });
  const wfuBtn = document.getElementById('wfu-submit-btn');
  if (wfuBtn) {
    const wfuBoxes = document.querySelectorAll("#wfu-form input[type='checkbox']");
    function wfuCheck() {
      wfuBtn.disabled = [...wfuBoxes].some((cb) => !cb.checked);
    }
    wfuCheck();
    wfuBoxes.forEach((cb) => cb.addEventListener('change', wfuCheck));
  }
});
