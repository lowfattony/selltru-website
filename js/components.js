/* SellTru lead attribution for Formspree form xlgakqbq.
   Captures the page URL, document.referrer, and landing UTMs.
   Partial popup submits are labeled lead_stage=partial. */
(function () {
  if (window.__selltruLeadTracking) return;
  window.__selltruLeadTracking = true;

  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

  function readStore() {
    try {
      return JSON.parse(sessionStorage.getItem("selltru_utm") || "{}") || {};
    } catch (e) {
      return {};
    }
  }
  function writeStore(obj) {
    try { sessionStorage.setItem("selltru_utm", JSON.stringify(obj)); } catch (e) {}
  }

  try {
    var params = new URLSearchParams(window.location.search);
    var stored = readStore();
    var changedUtm = false;
    UTM_KEYS.forEach(function (k) {
      var v = params.get(k);
      if (v) { stored[k] = v; changedUtm = true; }
    });
    if (changedUtm) writeStore(stored);
  } catch (e) {}

  function pageSlug() {
    var path = (window.location.pathname || "/").replace(/\/+$/, "") || "/";
    if (path === "/" || path === "/index.html") return "home";
    var parts = path.split("/").filter(Boolean);
    return (parts[parts.length - 1] || "home").replace(/\.html$/, "");
  }

  function calendlyUrl() {
    return "https://calendly.com/andrewd3/30min?hide_gdpr_banner=1&utm_source=selltru.com&utm_medium=cta&utm_content=" + encodeURIComponent(pageSlug());
  }
  window.selltruCalendlyUrl = calendlyUrl;

  function honeypotValue() {
    var honeys = document.querySelectorAll('input[name="_gotcha"]');
    for (var i = 0; i < honeys.length; i++) {
      if (honeys[i].value) return honeys[i].value;
    }
    return "";
  }

  function leadFields(stage) {
    var utm = readStore();
    var fields = {
      page_url: window.location.href,
      referrer: document.referrer || "",
      lead_stage: stage || "complete",
      _gotcha: honeypotValue()
    };
    UTM_KEYS.forEach(function (k) {
      if (utm[k]) fields[k] = utm[k];
    });
    return fields;
  }
  window.selltruLeadFields = leadFields;

  function inferStage(data) {
    if (data.lead_stage === "partial" || data.lead_stage === "complete") return data.lead_stage;
    if (data.submission_type === "partial") return "partial";
    return "complete";
  }

  if (typeof window.fetch === "function" && !window.fetch.__selltruPatched) {
    var origFetch = window.fetch;
    var patched = function (input, init) {
      try {
        var url = "";
        if (typeof input === "string") url = input;
        else if (input && input.url) url = input.url;
        if (url.indexOf("formspree.io/f/xlgakqbq") !== -1 && init && typeof init.body === "string") {
          var data = JSON.parse(init.body);
          if (data && typeof data === "object" && !Array.isArray(data)) {
            var stage = inferStage(data);
            var extra = leadFields(stage);
            Object.keys(extra).forEach(function (k) {
              if (data[k] == null || data[k] === "") data[k] = extra[k];
            });
            data.lead_stage = stage;
            if (extra._gotcha) data._gotcha = extra._gotcha;
            init = Object.assign({}, init, { body: JSON.stringify(data) });
          }
        }
      } catch (e) {}
      return origFetch.call(this, input, init);
    };
    patched.__selltruPatched = true;
    window.fetch = patched;
  }

  function injectFields(form) {
    if (!form || form.getAttribute("data-selltru-tracking") === "1") return;
    if (form.hasAttribute("data-netlify") && form.hasAttribute("hidden")) return;
    form.setAttribute("data-selltru-tracking", "1");
    var stage = form.getAttribute("data-lead-stage") || "complete";
    var wrap = document.createElement("div");
    wrap.setAttribute("data-selltru-fields", "1");
    wrap.hidden = true;
    function add(type, name, value) {
      var input = document.createElement("input");
      input.type = type;
      input.name = name;
      if (value != null) input.value = value;
      if (name === "_gotcha") {
        input.tabIndex = -1;
        input.autocomplete = "off";
        input.setAttribute("aria-hidden", "true");
        input.style.display = "none";
      }
      wrap.appendChild(input);
    }
    add("text", "_gotcha", "");
    add("hidden", "page_url", window.location.href);
    add("hidden", "referrer", document.referrer || "");
    add("hidden", "lead_stage", stage);
    var utm = readStore();
    UTM_KEYS.forEach(function (k) {
      add("hidden", k, utm[k] || "");
    });
    form.appendChild(wrap);
  }

  function boot() {
    document.querySelectorAll("form").forEach(injectFields);
    document.querySelectorAll('a[href*="calendly.com/andrewd3/30min"]').forEach(function (a) {
      if (a.href.indexOf("utm_medium=cta") === -1) a.href = calendlyUrl();
    });
    document.querySelectorAll(".calendly-inline-widget").forEach(function (el) {
      el.setAttribute("data-url", calendlyUrl());
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

/* Calendly loader lives in /js/calendly-loader.js so free-audit can use it too. */
/* Loads Calendly widget.js and widget.css together, only after a booking click. */
(function () {
  if (window.selltruLoadCalendly) return;
  if (!document.getElementById("selltru-calendly-nav")) {
    var navStyle = document.createElement("style");
    navStyle.id = "selltru-calendly-nav";
    navStyle.textContent = "body:has(.calendly-overlay) .nav-hamburger{visibility:hidden}";
    document.head.appendChild(navStyle);
  }
  var CSS_URL = "https://assets.calendly.com/assets/external/widget.css";
  var JS_URL = "https://assets.calendly.com/assets/external/widget.js";

  function append(tagName, attrs, done) {
    var el = document.createElement(tagName);
    Object.keys(attrs).forEach(function (key) { el.setAttribute(key, attrs[key]); });
    var settled = false;
    function finish(err) {
      if (settled) return;
      settled = true;
      done(err || null);
    }
    el.addEventListener("load", function () { finish(null); });
    el.addEventListener("error", function () { finish(new Error("load")); });
    document.head.appendChild(el);
  }

  window.selltruLoadCalendly = function (done) {
    var finished = false;
    var timer = setTimeout(function () { complete(new Error("timeout")); }, 4000);
    function complete(err) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      done(err);
    }
    var cssReady = !!document.querySelector('link[data-selltru-calendly-css="1"]');
    var jsReady = !!(window.Calendly && window.Calendly.initPopupWidget);
    if (cssReady && jsReady) { complete(null); return; }
    var pending = 2;
    function one(err) {
      if (finished) return;
      if (err) { complete(err); return; }
      pending -= 1;
      if (pending > 0) return;
      var tries = 0;
      var poll = setInterval(function () {
        tries += 1;
        if (window.Calendly && window.Calendly.initPopupWidget) {
          clearInterval(poll);
          complete(null);
        } else if (tries > 20) {
          clearInterval(poll);
          complete(new Error("missing"));
        }
      }, 50);
    }
    if (cssReady) one(null);
    else append("link", { rel: "stylesheet", href: CSS_URL, "data-selltru-calendly-css": "1" }, one);
    if (jsReady) one(null);
    else {
      var existing = document.querySelector('script[data-selltru-calendly="1"]');
      if (existing) {
        existing.addEventListener("load", function () { one(null); });
        existing.addEventListener("error", function () { one(new Error("load")); });
      } else {
        append("script", { src: JS_URL, async: "true", "data-selltru-calendly": "1" }, one);
      }
    }
  };

  if (window.__selltruCalendlyClick) return;
  window.__selltruCalendlyClick = true;
  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest('a[href*="calendly.com"]');
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    var url = link.href;
    var popupReady = window.Calendly && window.Calendly.initPopupWidget && document.querySelector('link[data-selltru-calendly-css="1"]');
    if (!popupReady) {
      /* Hold navigation only while the widget files load. A new tab is the fallback. */
      e.preventDefault();
      var settled = false;
      function openTab() {
        if (settled) return;
        settled = true;
        window.open(url, "_blank", "noopener");
      }
      var slow = setTimeout(openTab, 4000);
      window.selltruLoadCalendly(function (err) {
        if (settled) return;
        clearTimeout(slow);
        if (!err && window.Calendly && window.Calendly.initPopupWidget) {
          settled = true;
          window.Calendly.initPopupWidget({ url: url });
        } else {
          openTab();
        }
      });
      return;
    }
    e.preventDefault();
    window.Calendly.initPopupWidget({ url: url });
  });
})();

// ── Microsoft Clarity heatmap + session recording ────────────────
(function(c,l,a,r,i,t,y){
    c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
    t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
    y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window, document, "clarity", "script", "wmzqznte2l");


/* --- Audit Modal (shared across all pages) ------------------------------ */

function stickyAuditHeadline() {
  const path = window.location.pathname.toLowerCase();
  if (path.includes('walmart')) return 'Free Walmart Audit';
  if (path.includes('amazon')) return 'Free Amazon Audit';
  return 'Free Marketplace Audit';
}

function initAuditModal() {
  if (document.getElementById('audit-modal')) return; // already initialised

  // ── CSS ──
  var style = document.createElement('style');
  style.textContent = [
    '.modal-overlay{position:fixed;inset:0;z-index:1100;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(13,27,42,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);opacity:0;transition:opacity .26s ease;pointer-events:none;}',
    '.modal-overlay.modal-active{opacity:1;pointer-events:all;}',
    '.modal-box{background:#fff;border-radius:20px;width:100%;max-width:560px;max-height:90vh;overflow-y:auto;padding:40px 40px 36px;position:relative;transform:translateY(20px) scale(.98);transition:transform .26s cubic-bezier(.34,1.3,.64,1);}',
    '.modal-overlay.modal-active .modal-box{transform:none;}',
    '.modal-close{position:absolute;top:16px;right:16px;background:none;border:none;cursor:pointer;font-size:22px;line-height:1;color:#94A3B8;padding:6px 8px;border-radius:8px;transition:color .15s,background .15s;}',
    '.modal-close:hover{color:#0D1B2A;background:rgba(0,0,0,.06);}',
    '.modal-header{margin-bottom:16px;}',
    '.modal-header h2{font-family:"Plus Jakarta Sans",-apple-system,sans-serif;font-size:22px;font-weight:800;color:#0D1B2A;margin-bottom:6px;}',
    '.modal-header .modal-sub{font-size:14px;color:#64748B;}',
    '.modal-progress-bar{height:4px;background:#E2E8F0;border-radius:2px;margin-bottom:6px;overflow:hidden;}',
    '.modal-progress{height:100%;background:linear-gradient(90deg,#1A56DB,#FF6B35);border-radius:2px;transition:width .4s ease;}',
    '.modal-step-label{font-size:12px;font-weight:600;color:#475569;margin-bottom:20px;text-transform:uppercase;letter-spacing:.04em;}',
    '.modal-step{display:none;} .modal-step.active{display:block;}',
    '.modal-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;}',
    '.modal-field{margin-bottom:12px;}',
    '.modal-field label{display:block;font-size:12px;font-weight:600;color:#334155;text-transform:uppercase;letter-spacing:.04em;margin-bottom:5px;}',
    '.modal-field input,.modal-field select{width:100%;padding:10px 14px;border:1.5px solid #E2E8F0;border-radius:10px;font-size:14px;color:#1E293B;font-family:"Inter",-apple-system,sans-serif;background:#fff;transition:border-color .15s;}',
    '.modal-field input:focus,.modal-field select:focus{outline:none;border-color:#1A56DB;}',
    '.modal-submit{width:100%;margin-top:8px;padding:14px;background:#FF6B35;color:#fff;font-family:"Plus Jakarta Sans",-apple-system,sans-serif;font-size:16px;font-weight:700;border:none;border-radius:12px;cursor:pointer;transition:background .2s;}',
    '.modal-submit:hover{background:#E55A28;}',
    '.modal-submit:disabled{opacity:.6;cursor:not-allowed;}',
    '.modal-success{display:none;text-align:center;padding:20px 0;}',
    '.modal-success h3{font-family:"Plus Jakarta Sans",-apple-system,sans-serif;font-size:20px;font-weight:800;color:#0D1B2A;margin-bottom:8px;}',
    '.modal-success p{color:#64748B;font-size:14px;line-height:1.6;}',
    '.modal-success .calendly-inline-widget{margin-top:14px;border-radius:8px;overflow:hidden;}',
    '.modal-box-calendly{max-width:700px !important;}',
    '@media(max-width:520px){.modal-box{padding:28px 20px 24px;}.modal-row{grid-template-columns:1fr;}}'
  ].join('');
  document.head.appendChild(style);

  // ── HTML ──
  var overlay = document.createElement('div');
  overlay.id = 'audit-modal';
  overlay.className = 'modal-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'modal-title');
  overlay.hidden = true;
  overlay.innerHTML = [
    '<div class="modal-box">',
    '  <button class="modal-close" id="modal-close-btn" aria-label="Close">&times;</button>',
    '  <div class="modal-header" id="modal-header">',
    '    <h2 id="modal-title">Get Your ' + stickyAuditHeadline() + '</h2>',
    '    <p class="modal-sub">Tell us where you sell. We’ll review your listings and ad spend.</p>',
    '  </div>',
    '  <div class="modal-progress-bar" id="modal-prog-bar"><div class="modal-progress" id="modal-progress" style="width:50%"></div></div>',
    '  <p class="modal-step-label" id="modal-step-label" aria-live="polite">Step 1 of 2: Your Info</p>',
    '  <form id="modal-audit-form" novalidate>',
    '    <div id="modal-step-1" class="modal-step active">',
    '      <div class="modal-field"><label for="m-fname">First Name *</label><input type="text" autocomplete="given-name" id="m-fname" name="first-name" placeholder="Jane"></div>',
    '      <div class="modal-field"><label for="m-email">Work Email *</label><input type="email" autocomplete="email" id="m-email" name="email" placeholder="jane@brand.com"></div>',
    '      <p style="font-size:13px;color:#475569">Continue to share your contact details with SellTru for audit follow-up.</p>',
    '      <p id="contact-warning" role="alert" style="font-size:14px;color:#a11d30"></p>',
    '      <button type="button" id="modal-next-btn" class="modal-submit">Continue →</button>',
    '    </div>',
    '    <div id="modal-step-2" class="modal-step">',
    '      <div class="modal-field"><label for="m-phone">Phone <span style="opacity:.65;font-weight:400;text-transform:none">(optional)</span></label><input type="tel" id="m-phone" name="phone" placeholder="(555) 000-0000"></div>',
    '      <div class="modal-field"><label for="m-company">Company / Brand Name *</label><input type="text" id="m-company" name="company" placeholder="Your Brand LLC"></div>',
    '      <div class="modal-field"><label for="m-marketplace">Which marketplace(s)? *</label><select id="m-marketplace" name="marketplace"><option value="" disabled selected>Select marketplace...</option><option value="amazon">Amazon only</option><option value="walmart">Walmart.com only</option><option value="both">Both Amazon &amp; Walmart.com</option></select></div>',
    '      <div class="modal-row">',
    '        <div class="modal-field"><label for="m-revenue">Annual revenue *</label><select id="m-revenue" name="revenue"><option value="" disabled selected>Select range...</option><option value="pre-launch">Pre-launch</option><option value="under-250k">Under $250K</option><option value="250k-1m">$250K – $1M</option><option value="1m-5m">$1M – $5M</option><option value="5m-20m">$5M – $20M</option><option value="over-20m">Over $20M</option></select></div>',
    '        <div class="modal-field"><label for="m-adspend">Monthly ad spend <span style="opacity:.65;font-weight:400;text-transform:none">(optional)</span></label><select id="m-adspend" name="adspend"><option value="" disabled selected>Select range...</option><option value="none">Not running ads</option><option value="under-2k">Under $2K/mo</option><option value="2k-10k">$2K – $10K/mo</option><option value="10k-50k">$10K – $50K/mo</option><option value="50k-plus">$50K+/mo</option></select></div>',
    '      </div>',
    '      <p id="business-warning" role="alert" style="font-size:14px;color:#a11d30"></p>',
    '      <button type="submit" id="modal-submit-btn" class="modal-submit">Send My Audit Request →</button>',
    '      <button type="button" id="modal-back" style="border:0;background:none;color:#064dcf;font-weight:600;padding:14px;cursor:pointer">← Edit contact details</button>',
    '    </div>',
    '  </form>',
    '  <div class="modal-success" id="modal-success">',
    '    <h3>Application received.</h3>',
    '    <p>Choose a time to talk through your account with Andrew.</p>',
    '    <div class="calendly-inline-widget" data-url="https://calendly.com/andrewd3/30min?hide_gdpr_banner=1" style="min-width:280px;height:700px;"></div>',
    '  </div>',
    '</div>'
  ].join('');
  document.body.appendChild(overlay);


  // ── JS ──
  let returnFocus;
  let closeTimer;
  function openModal(e) {
    clearTimeout(closeTimer);
    returnFocus = document.activeElement;
    if (e) e.preventDefault();
    var step1     = document.getElementById('modal-step-1');
    var step2     = document.getElementById('modal-step-2');
    var success   = document.getElementById('modal-success');
    var form      = document.getElementById('modal-audit-form');
    var header    = document.getElementById('modal-header');
    var progBar   = document.getElementById('modal-prog-bar');
    var stepLabel = document.getElementById('modal-step-label');
    var prog      = document.getElementById('modal-progress');
    var mb        = overlay.querySelector('.modal-box');

    if (step1) step1.classList.add('active');
    if (step2) step2.classList.remove('active');
    if (success)   success.style.display   = 'none';
    if (form) {
      form.style.display = '';
      form.reset();
      form.querySelectorAll('[role="alert"]').forEach(node => node.textContent = '');
      const submit = form.querySelector('#modal-submit-btn');
      submit.disabled = false;
      submit.textContent = 'Send My Audit Request →';
    }
    if (header)    header.style.display    = '';
    if (progBar)   progBar.style.display   = '';
    if (stepLabel) { stepLabel.style.display = ''; stepLabel.textContent = 'Step 1 of 2: Your Info'; }
    if (prog)      prog.style.width = '50%';
    if (mb)        mb.classList.remove('modal-box-calendly');
    overlay.querySelectorAll('.modal-field input,.modal-field select').forEach(function(el) { el.style.borderColor = ''; });

    overlay.hidden = false;
    overlay.querySelector('#m-fname').focus({preventScroll:true});
    requestAnimationFrame(function() {
      requestAnimationFrame(function() { overlay.classList.add('modal-active'); });
    });
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    overlay.classList.remove('modal-active');
    document.body.style.overflow = '';
    closeTimer = setTimeout(function() { overlay.hidden = true; }, 260);
    if (returnFocus) returnFocus.focus({preventScroll:true});
  }

  overlay.addEventListener('keydown', function(e) {
    if (e.key !== 'Tab') return;
    const items = [...overlay.querySelectorAll('button:not(:disabled), input, select, a[href], iframe')]
      .filter(item => item.getClientRects().length && item.tabIndex >= 0);
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  window.openAuditModal = openModal;

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  overlay.addEventListener('click', function(e) { if (e.target === overlay) closeModal(); });
  document.addEventListener('keydown', function(e) { if (e.key === 'Escape' && !overlay.hidden) closeModal(); });
  document.addEventListener('click', function(e) {
    var trigger = e.target.closest('[data-modal-trigger="audit"]');
    if (trigger) openModal(e);
  });

  // Step 1: Next button
  var lastContact = '';
  document.getElementById('modal-back').onclick = function () {
    if (document.getElementById('modal-submit-btn').disabled) return;
    document.getElementById('modal-step-2').classList.remove('active');
    document.getElementById('modal-step-1').classList.add('active');
    document.getElementById('modal-progress').style.width = '50%';
    document.getElementById('modal-step-label').textContent = 'Step 1 of 2: Your Info';
    document.getElementById('m-fname').focus();
  };
  document.getElementById('modal-next-btn').addEventListener('click', function() {
    var fname = document.getElementById('m-fname');
    var email = document.getElementById('m-email');
    var valid = true;
    fname.style.borderColor = '';
    email.style.borderColor = '';
    if (!fname.value.trim()) { fname.style.borderColor = '#EF4444'; fname.focus(); valid = false; }
    var emailVal = email.value.trim();
    if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      email.style.borderColor = '#EF4444';
      if (valid) email.focus();
      valid = false;
    }
    document.getElementById('contact-warning').textContent = valid ? '' : 'Enter your first name and a valid email address.';
    if (!valid) return;

    var contact = JSON.stringify([fname.value.trim(),emailVal]);
    if (lastContact !== contact) {
      lastContact = contact;
      fetch('https://formspree.io/f/xlgakqbq', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ 'first-name': fname.value.trim(), email: emailVal, submission_type: 'partial', lead_stage: 'partial' })
      }).catch(function () { if (lastContact === contact) lastContact = ''; });
      window.gtag && gtag('event', 'sign_up', { event_category: 'conversion', event_label: 'modal_step1_partial' });
    }

    document.getElementById('modal-step-1').classList.remove('active');
    document.getElementById('modal-step-2').classList.add('active');
    document.getElementById('m-phone').focus();
    document.getElementById('modal-progress').style.width = '80%';
    document.getElementById('modal-step-label').textContent = 'Step 2 of 2: Your Business';
  });

  // Step 2: form submit
  var form = document.getElementById('modal-audit-form');
  form.addEventListener('submit', function(e) {
    e.preventDefault();
    if (document.getElementById('modal-step-1').classList.contains('active')) {
      document.getElementById('modal-next-btn').click();
      return;
    }
    var company     = document.getElementById('m-company');
    var marketplace = document.getElementById('m-marketplace');
    var revenue     = document.getElementById('m-revenue');
    var adspend     = document.getElementById('m-adspend');
    var valid = true;
    [company, marketplace, revenue, adspend].forEach(function(el) { el.style.borderColor = ''; });
    if (!company.value.trim())  { company.style.borderColor    = '#EF4444'; if (valid) company.focus();     valid = false; }
    if (!marketplace.value)     { marketplace.style.borderColor = '#EF4444'; if (valid) marketplace.focus(); valid = false; }
    if (!revenue.value)         { revenue.style.borderColor    = '#EF4444'; if (valid) revenue.focus();     valid = false; }
    document.getElementById('business-warning').textContent = valid ? '' : 'Enter your brand, marketplace and annual revenue.';
    if (!valid) return;

    var btn = document.getElementById('modal-submit-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

    var fname   = document.getElementById('m-fname');
    var emailEl = document.getElementById('m-email');
    var phone   = document.getElementById('m-phone');
    var data = {
      'first-name': fname   ? fname.value.trim()   : '',
      email:        emailEl ? emailEl.value.trim() : '',
      company:      company.value.trim(),
      marketplace:  marketplace.value,
      revenue:      revenue.value,
      source:       'Marketplace review modal',
      field_notes:  document.querySelector('#modal-audit-form [name=field_notes]:checked')?.value,
      adspend:      adspend.value
    };
    var phoneVal = phone ? phone.value.trim() : '';
    if (phoneVal) data.phone = phoneVal;

    fetch('https://formspree.io/f/xlgakqbq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(data)
    }).then(function(r) {
      if (r.ok) {
        window.gtag && gtag('event', 'generate_lead', { event_category: 'conversion', event_label: 'modal_audit_form' });
        window.oaiq && oaiq('measure','registration_completed',{type:'customer_action'});
        form.style.display = 'none';
        var hdr = document.getElementById('modal-header');
        var pb  = document.getElementById('modal-prog-bar');
        var sl  = document.getElementById('modal-step-label');
        if (hdr) hdr.style.display = 'none';
        if (pb)  pb.style.display  = 'none';
        if (sl)  sl.style.display  = 'none';
        var s = document.getElementById('modal-success');
        if (s) {
          s.style.display = 'block';
          s.tabIndex = -1;
          s.focus();
          var mb = overlay.querySelector('.modal-box');
          if (mb) mb.classList.add('modal-box-calendly');
          window.selltruLoadCalendly(function () {
            if (window.Calendly && window.Calendly.initInlineWidget) {
              var calEl = s.querySelector('.calendly-inline-widget');
              if (calEl) Calendly.initInlineWidget({ url: calEl.dataset.url, parentElement: calEl });
            }
          });
        }
      } else {
        if (btn) { btn.disabled = false; btn.textContent = 'Send My Audit Request →'; }
        alert('Something went wrong. Please email us at contact@selltru.com');
      }
    }).catch(function() {
      if (btn) { btn.disabled = false; btn.textContent = 'Send My Audit Request →'; }
      alert('Something went wrong. Please email us at contact@selltru.com');
    });
  });
}

if (document.querySelector('[data-modal-trigger="audit"]')) initAuditModal();

if (document.querySelector('#plan-form, #about-contact-form, #listing-form, #modal-audit-form, .lm-audit-form')) {
  const notes = document.createElement('script');
  notes.src = '/js/field-notes.js';
  document.head.appendChild(notes);
}
