(() => {
  const root = document.getElementById('st-price');
  const fields = [...root.querySelectorAll('input')];
  const target = root.querySelector('output');
  const meter = root.querySelector('.ec-meter');
  const status = document.getElementById('ec-status');
  const error = document.getElementById('ec-error');
  const print = document.getElementById('ec-print');
  const money = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  function update() {
    const invalid = fields.find((input) => !input.validity.valid);
    print.disabled = !!invalid;
    meter.hidden = !!invalid;
    if (invalid) {
      error.textContent = invalid.parentElement.textContent + ' — ' + invalid.validationMessage;
      target.value = '—';
      root.querySelectorAll('dd').forEach((item) => (item.textContent = '—'));
      status.textContent = 'Complete all four inputs to see your scenario.';
      return;
    }
    error.textContent = '';
    const [fee, margin, ads, sales] = fields.map((input) => input.valueAsNumber);
    // Integer basis points keep exact break-even amounts from rounding up a dollar.
    const points = Math.round(margin * 100);
    const threshold = Math.max(0, Math.ceil(((fee + ads) * 10000) / points));
    const gross = sales * points;
    const marketing = gross - ads * 10000;
    const net = marketing - fee * 10000;
    target.value = money.format(threshold);
    document.getElementById('ec-gross').textContent = money.format(gross / 10000);
    document.getElementById('ec-marketing').textContent = money.format(marketing / 10000);
    document.getElementById('ec-net').textContent = money.format(net / 10000);
    const scale = Math.max(1, sales, threshold) * 1.12;
    meter.style.setProperty('--sales', (sales / scale) * 100 + '%');
    meter.style.setProperty('--threshold', (threshold / scale) * 100 + '%');
    meter.dataset.covered = String(net >= 0);
    const gap = sales - threshold;
    if (!threshold) {
      status.textContent = 'Ad savings alone cover the fee if sales hold steady.';
    } else if (!gap) {
      status.textContent = 'Your extra sales meet the break-even target.';
    } else {
      status.textContent =
        'Your extra sales are ' +
        money.format(Math.abs(gap)) +
        (gap > 0 ? ' above' : ' below') +
        ' the break-even target.';
    }
  }

  root.addEventListener('input', update);
  document.getElementById('ec-reset').addEventListener('click', () => {
    fields.forEach((input) => (input.value = input.defaultValue));
    update();
  });
  print.addEventListener('click', () => window.print());
  window.addEventListener('pageshow', update);
  update();
})();
