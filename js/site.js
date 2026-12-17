// Progressive enhancements shared by the static pages.
(() => {
  const menu = document.querySelector('.st-head button');
  if (menu) {
    const nav = document.getElementById('st-links');
    const toggle = (open) => {
      menu.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
      if (open) nav.querySelector('a')?.focus();
    };
    document.addEventListener('focusin', (event) => {
      if (!menu.contains(event.target) && !nav.contains(event.target)) toggle(false);
    });
    menu.onclick = () => toggle(!nav.classList.contains('is-open'));
    document.addEventListener('click', (event) => {
      if (!menu.contains(event.target)) toggle(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        toggle(false);
        menu.focus();
      }
    });
  }

  const finder = document.getElementById('st-finder');
  if (finder) {
    const paths = [
      [
        'amazon-ppc-management',
        'amazon-listing-optimization-services',
        'amazon-fba-management-services',
        'amazon-account-management-services',
        'amazon-a-plus-content',
      ],
      [
        'walmart-connect-ads-agency',
        'walmart-listing-optimization-services',
        'walmart-wfs-management',
        'walmart-marketplace-agency',
        'walmart-a-plus-content',
      ],
    ];
    finder.onsubmit = (event) => {
      event.preventDefault();
      const [market, goal] = finder.querySelectorAll('select');
      location.assign('/' + paths[market.selectedIndex][goal.selectedIndex]);
    };
  }

  const bids = document.getElementById('st-bid');
  if (bids) {
    const [profit, orders] = bids.querySelectorAll('input');
    const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    const calculate = () => {
      bids.querySelector('output').value =
        profit.validity.valid && orders.validity.valid
          ? dollars.format((profit.valueAsNumber * orders.valueAsNumber) / 100)
          : 'Check both values';
    };
    bids.oninput = calculate;
    calculate();
  }

  const price = document.getElementById('st-price');
  if (price) {
    const [fee, margin] = price.querySelectorAll('input');
    const dollars = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    });
    const calculate = () => {
      price.querySelector('output').value =
        fee.validity.valid && margin.validity.valid
          ? dollars.format(Math.ceil((fee.valueAsNumber * 100) / margin.valueAsNumber))
          : 'Check both values';
    };
    price.oninput = calculate;
    calculate();
  }

  const search = document.getElementById('st-search');
  if (search) {
    const input = search.querySelector('input');
    const filters = document.querySelectorAll('.filter-btn');
    const cards = [...document.querySelectorAll('.blog-card, .q-card')];
    const groups = document.querySelectorAll('.q-section');
    const match = () => {
      const words = input.value.toLowerCase().trim().split(/\s+/);
      const category = document.querySelector('.filter-btn.active')?.dataset.filter;
      let count = 0;
      cards.forEach((card) => {
        const text = card.textContent.toLowerCase();
        card.hidden =
          Boolean(category && category !== 'all' && card.dataset.category !== category) ||
          !words.every((word) => text.includes(word));
        if (!card.hidden) count++;
      });
      groups.forEach((group) => {
        group.hidden = !group.querySelector('.q-card:not([hidden])');
        document.querySelector('.q-nav-tab[href="#' + group.id + '"]').hidden = group.hidden;
      });
      search.querySelector('[role=status]').textContent = count
        ? count + (count === 1 ? ' result' : ' results')
        : 'No matches. Try a shorter search or another category.';
      search.querySelector('button').disabled = !count;
      filters.forEach((button) =>
        button.setAttribute('aria-pressed', String(button.classList.contains('active'))),
      );
    };
    filters.forEach((button) =>
      button.addEventListener('click', () => {
        filters.forEach((option) => option.classList.toggle('active', option === button));
        match();
      }),
    );
    input.oninput = match;
    search.onsubmit = (e) => {
      e.preventDefault();
      const first = document.querySelector('.blog-card:not([hidden]), .q-section:not([hidden])');
      if (first) {
        first.tabIndex = -1;
        first.focus({ preventScroll: true });
        first.scrollIntoView({ block: 'start' });
      }
    };
    match();
  }

  const article = document.querySelector('.blog-article');
  if (article) {
    const toc = article.querySelector('.st-toc') || document.createElement('details');
    if (!toc.parentNode) {
      toc.className = 'st-toc';
      toc.innerHTML = '<summary>In this guide</summary><nav aria-label="In this guide"></nav>';
      article.querySelector('h1').after(toc);
    }
    article.querySelectorAll('h2').forEach((heading, i) => {
      heading.id ||= 'guide-section-' + (i + 1);
      const link = document.createElement('a');
      link.href = '#' + heading.id;
      link.textContent = heading.textContent;
      toc.querySelector('nav').append(link);
    });
    toc.hidden = !toc.querySelector('a');
    const bar = article.querySelector('.st-read');
    const progress = () => {
      const ratio =
        -article.getBoundingClientRect().top / Math.max(1, article.offsetHeight - innerHeight);
      bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, ratio)) + ')';
    };
    document.addEventListener('scroll', progress, { passive: true });
    progress();
  }

  // Measure intent separately from a completed booking. Never include form values.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link || !window.gtag) return;
    if (link.hostname === 'calendly.com' || link.hash === '#audit') {
      window.gtag('event', link.hash === '#audit' ? 'audit_click' : 'booking_click', {
        placement: link.closest('header, footer, section, dialog')?.tagName.toLowerCase() || 'body',
      });
    }
  });
})();

document.querySelectorAll('[data-mk-report]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || !window.HTMLDialogElement) return;
    event.preventDefault();
    const dialog = document.createElement('dialog');
    dialog.className = 'mk-proof';
    dialog.innerHTML =
      '<div><a target="_blank" rel="noopener">Open full size →</a><button type="button" aria-label="Close report">×</button></div><img>';
    const image = dialog.querySelector('img');
    image.src = dialog.querySelector('a').href = link.href;
    image.alt = link.querySelector('img')?.alt || link.querySelector('b').innerText;
    dialog.setAttribute('aria-label', image.alt);
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.close();
    };
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  });
});
