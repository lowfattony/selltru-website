// Ask only on completed review forms, once the production automations are enabled.
(() => {
  const targets = document.querySelectorAll(
    '#plan-form, #about-contact-form, #listing-form, #modal-audit-form, #lp-form, #modal-form, .lm-audit-form',
  );
  if (!targets.length) return;
  fetch('/.netlify/functions/lifecycle?enabled')
    .then(async (response) => {
      if (!response.ok || (await response.json()).enabled !== true) return;
      for (const form of targets) {
        const button = form.querySelector('button[type="submit"]');
        const delivery = form.querySelector('#delivery');
        if (!button || form.querySelector('[name=field_notes]')) continue;
        const label = document.createElement('label');
        label.style.cssText =
          'display:flex;align-items:flex-start;gap:10px;margin:12px 0;text-align:left;font:400 14px/1.5 system-ui;letter-spacing:normal;text-transform:none;color:#304768';
        label.innerHTML =
          '<input type="checkbox" name="field_notes" value="notes-v1" style="flex:0 0 18px;appearance:auto;width:18px;height:18px;margin:2px 0;accent-color:#075bfa"><span>Also send me three SellTru marketplace tips over 10 days. Optional. Unsubscribe anytime.</span>';
        if (delivery) delivery.append(label);
        else button.before(label);
      }
    })
    .catch(() => {}); // The primary form stays usable when email automation is offline.
})();
