// Use whole days so a fractional day never delays a replenishment decision.
(() => {
  const panel = document.querySelector('.wm-stock');
  const [units, daily, lead] = panel.querySelectorAll('input');
  const result = panel.querySelector('output');
  function recalculate() {
    if (![units, daily, lead].every(input => input.validity.valid)) {
      result.value = 'Check all three values';
      return;
    }
    const days = Math.floor(units.valueAsNumber / daily.valueAsNumber) - lead.valueAsNumber;
    result.value = days <= 0 ? 'Reorder now' : days + (days === 1 ? ' day' : ' days') + ' to reorder';
  }
  panel.addEventListener('input', recalculate);
  recalculate();
})();
