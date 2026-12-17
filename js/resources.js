(() => {
  const id = (name) => document.getElementById(name);
  const all = (sel) => [...document.querySelectorAll(sel)];
  const form = id('r-calculator');
  if (form) {
    const walmart = form.dataset.tool === 'walmart';
    const out = id('results-inner');
    const num = (name) => id(name).valueAsNumber;
    const fmt = (v, places = 1) => v.toLocaleString('en-US', { maximumFractionDigits: places });
    const usd = (v) => '$' + fmt(v, 2);
    const row = (k, v) => '<dt>' + k + '</dt><dd>' + v + '</dd>';
    const meter = (v) =>
      '<span class="r-meter" aria-hidden="true"><i style="width:' + Math.min(v, 100) + '%"></i></span>';
    let budgetMode = false;
    function projection() {
      const roas = (num('aov-goal') * num('r-cvr')) / 100 / Number(id('r-cpc').value);
      const budget = budgetMode ? num('monthly-budget') : num('revenue-goal') / roas;
      const sales = budget * roas;
      const orders = sales / num('aov-goal');
      const phases = [60, 80, 100]
        .map(
          (pct, i) =>
            '<div class="r-phase"><span>Month ' +
            (i + 1) +
            '</span>' +
            meter(pct) +
            '<span>' +
            usd((sales * pct) / 100) +
            '</span></div>',
        )
        .join('');
      return (
        '<span class="r-type">' +
        (budgetMode ? 'Projected monthly ad sales' : 'Estimated monthly ad budget') +
        '</span><strong>' +
        usd(budgetMode ? sales : budget) +
        '</strong><dl>' +
        row('Daily spend (30 days)', usd(budget / 30)) +
        row('Monthly clicks', fmt(budget / Number(id('r-cpc').value), 0)) +
        row('Monthly orders', fmt(orders, 0)) +
        row('Return on ad spend', fmt(roas, 2) + '×') +
        '</dl><h3>Illustrative ad sales</h3>' +
        phases +
        '<p>With the same budget each month, this example assumes conversion reaches 60%, 80% and then 100% of your target rate.</p>'
      );
    }
    function tacos() {
      const spend = num('ad-spend'),
        sales = num('total-sales'),
        ads = num('ad-sales');
      const pct = (spend / sales) * 100;
      const [lo, hi, range] = {
        launch: [25, 50, '25–50%'],
        growth: [10, 20, '10–20%'],
        mature: [0, 15, 'under 15%'],
      }[id('stage').value];
      const tip =
        spend === 0
          ? 'No spend recorded. Check that all campaigns are included.'
          : pct > hi || (lo === 0 && pct >= hi)
            ? 'Review search terms with clicks and no orders before adding budget.'
            : pct < lo
              ? 'Check if profitable campaigns run out of budget while you still have stock.'
              : 'Track total sales alongside spend to see whether ads are growing demand.';
      return (
        '<span class="r-type">Total advertising cost of sales</span><strong>' +
        fmt(pct, 2) +
        '%</strong>' +
        meter(pct) +
        '<dl>' +
        row('Stage benchmark', range) +
        (Number.isFinite(ads)
          ? row('ACoS', ads ? fmt((spend / ads) * 100) + '%' : 'No ad sales') +
            row('Ad share of sales', fmt((ads / sales) * 100) + '%') +
            row('Other sales', usd(sales - ads))
          : '') +
        '</dl><h3>What to check next</h3><p>' +
        tip +
        '</p>'
      );
    }
    function update() {
      if (!walmart)
        id('ad-sales').setCustomValidity(
          num('ad-sales') > num('total-sales')
            ? 'Ad sales cannot exceed total sales for this period.'
            : '',
        );
      const invalid = [...form.elements].find((el) => el.willValidate && !el.validity.valid);
      out.textContent = '';
      if (invalid) out.textContent = invalid.validationMessage;
      else out.innerHTML = walmart ? projection() : tacos();
    }
    function setMode(budget) {
      budgetMode = budget;
      for (const [field, key, active] of [
        ['monthly-budget', 'btn-budget', budget],
        ['revenue-goal', 'btn-goal', !budget],
      ]) {
        id(field).disabled = !active;
        id(field).closest('label').hidden = !active;
        id(key).setAttribute('aria-pressed', String(active));
      }
      update();
    }
    if (walmart) {
      id('btn-budget').onclick = () => setMode(true);
      id('btn-goal').onclick = () => setMode(false);
      setMode(false);
    } else update();
    form.oninput = update;
    form.onreset = () => setTimeout(() => (walmart ? setMode(false) : update()), 0);
    form.onsubmit = (e) => {
      e.preventDefault();
      update();
      id('results').focus({ preventScroll: true });
      id('results').scrollIntoView({ block: 'center' });
      window.gtag?.('event', walmart ? 'walmart_budget_calculated' : 'tacos_calculated', {
        event_category: 'engagement',
        event_label: walmart ? (budgetMode ? 'budget' : 'goal') : id('stage').value,
      });
    };
  }
  const search = id('st-search');
  const more = document.querySelector('.r-more button');
  if (more) {
    const empty = document.querySelector('.r-empty');
    const query = search.querySelector('input');
    let limit = 9;
    function paginate(extend = false) {
      const cards = all('.blog-card:not([hidden])');
      if (!extend) limit = 9;
      const first = cards[limit];
      if (extend) limit += 9;
      cards.forEach((el, i) => el.classList.toggle('r-paged', i >= limit));
      more.hidden = cards.length <= limit;
      empty.hidden = cards.length !== 0;
      if (extend) first?.querySelector('a')?.focus({ preventScroll: true });
    }
    query.addEventListener('input', () => paginate());
    all('.filter-btn').forEach((el) => el.addEventListener('click', () => paginate()));
    more.onclick = () => paginate(true);
    empty.querySelector('button').onclick = () => {
      query.value = '';
      document.querySelector('[data-filter="all"]').click();
      query.focus();
    };
    paginate();
  }
  const topics = all('.q-section');
  if (topics.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting)
            all('.q-nav-tab').forEach((el) =>
              el.hash === '#' + entry.target.id
                ? el.setAttribute('aria-current', 'location')
                : el.removeAttribute('aria-current'),
            );
      },
      { rootMargin: '-20% 0px -60%' },
    );
    topics.forEach((el) => observer.observe(el));
    search.addEventListener('submit', () => {
      const first = document.querySelector('.q-card:not([hidden])');
      if (first) first.open = true;
    });
  }
  const checks = all('.checklist-item input');
  if (checks.length) {
    const key = 'selltru.checklist.v1';
    const groups = all('.r-check-group');
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      checks.forEach((el) => (el.checked = saved.includes(el.value)));
    } catch {}
    function progress() {
      const done = checks.filter((el) => el.checked).map((el) => el.value);
      id('progress-score').textContent = done.length + ' of ' + checks.length + ' checked';
      id('progress-fill').value = done.length;
      groups.forEach(
        (el) =>
          (el.querySelector('small').textContent =
            el.querySelectorAll('input:checked').length + ' / ' + el.querySelectorAll('input').length),
      );
      try {
        localStorage.setItem(key, JSON.stringify(done));
        id('r-saved').textContent = 'Progress saved on this browser.';
      } catch {
        id('r-saved').textContent = 'Browser storage unavailable. Print to keep a copy.';
      }
      id('r-reset').disabled = !done.length;
    }
    progress();
    checks.forEach((el) => (el.onchange = progress));
    const expanded = () => groups.every((el) => el.open);
    groups.forEach(
      (el) =>
        (el.ontoggle = () => (id('r-all').textContent = expanded() ? 'Collapse all' : 'Expand all')),
    );
    id('r-all').onclick = () => {
      const open = !expanded();
      groups.forEach((el) => (el.open = open));
    };
    id('r-reset').onclick = () => {
      if (confirm('Clear all checked items in this browser?')) {
        checks.forEach((el) => (el.checked = false));
        progress();
      }
    };
    all('.r-print').forEach((el) => (el.onclick = () => window.print()));
    let previous;
    window.addEventListener('beforeprint', () => {
      previous = groups.map((el) => el.open);
      groups.forEach((el) => (el.open = true));
    });
    window.addEventListener('afterprint', () => groups.forEach((el, i) => (el.open = previous[i])));
  }
})();
