(() => {
  const picker = document.querySelector('.plan-switch');
  const options = [...picker.querySelectorAll('button')];
  const field = document.querySelector('#plan-interest');
  const printButton = document.querySelector('#save-plan');

  function select(index, track = true) {
    const key = options[index].getAttribute('aria-controls');
    options.forEach((button, n) => {
      button.setAttribute('aria-pressed', String(n === index));
      document.getElementById(button.getAttribute('aria-controls')).hidden = n !== index;
    });
    field.selectedIndex = index;
    const labels = document.getElementById(key).dataset.chart.split('|');
    document.querySelectorAll('.tracks i').forEach((bar, n) => (bar.textContent = labels[n]));
    if (track) {
      window.gtag?.('event', 'plan_selected', { priority: key });
    }
  }

  const priority = new URLSearchParams(location.search).get('priority');
  const requested = options.findIndex(button => button.getAttribute('aria-controls') === priority);
  if (requested !== -1) field.selectedIndex = requested;
  options.forEach((button, i) => button.addEventListener('click', () => select(i)));
  field.addEventListener('change', () => select(field.selectedIndex));
  window.addEventListener('pageshow', () => select(field.selectedIndex, false));
  printButton.onclick = () => window.print();
  select(field.selectedIndex, false);
  picker.hidden = printButton.hidden = false;
})();
