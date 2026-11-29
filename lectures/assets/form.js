/* Lectures lead form -> Google Apps Script (same endpoint as the site forms; kind:'lectures' routes it to
   the sheet "Legal Mind - לידים הרצאות וסדנאות", with no e-mail notification). Validation runs here and again on the server. */
(function () {
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbzuDDI1SZ2ivpyxRWAKItnbCcVzXgT3Tf9MPLF_WbnZSSUwioEW9PNBitIR5S3jYDYF/exec';
  var TOKEN = 'lm-sheets-2f9KdQ7xZ';
  document.querySelectorAll('form.lec-form').forEach(function (f) { init(f); });
  function init(f) {
  var MSG = { req: 'זהו שדה חובה', name: 'נא לכתוב לפחות 2 תווים', email: 'כתובת המייל אינה תקינה. בדקו שאין רווחים ושיש @ וסיומת', phone: 'מספר הטלפון אינו תקין', privacy: 'יש לאשר שקראתם את מדיניות הפרטיות' };
  var utm = {};
  try { var up = new URLSearchParams(location.search); ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (k) { utm[k] = (up.get(k) || '').slice(0, 200); }); } catch (_) {}
  function normPhone(v) { var d = String(v || '').replace(/[\s\-().]/g, ''); if (/^\+972/.test(d)) d = '0' + d.slice(4); else if (/^972/.test(d)) d = '0' + d.slice(3); return d; }
  function okEmail(v) { v = String(v || '').trim(); return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v) && !/[֐-׿]/.test(v) && v.length <= 254; }
  function okPhone(v) { return /^0\d{8,9}$/.test(normPhone(v)); }
  var rules = [
    ['firstName', function (v) { return !v.trim() ? MSG.req : v.trim().length < 2 ? MSG.name : ''; }],
    ['lastName', function (v) { return !v.trim() ? MSG.req : v.trim().length < 2 ? MSG.name : ''; }],
    ['phone', function (v) { return !v.trim() ? MSG.req : okPhone(v) ? '' : MSG.phone; }],
    ['email', function (v) { return !v.trim() ? MSG.req : okEmail(v) ? '' : MSG.email; }]
  ];
  function show(el, err) {
    var box = el.closest('.fx'), m = box && box.querySelector('.fmsg');
    if (box) box.classList.toggle('bad', !!err);
    el.setAttribute('aria-invalid', err ? 'true' : 'false');
    if (m) m.textContent = err || '';
    return !err;
  }
  rules.forEach(function (r) {
    var el = f.elements[r[0]], touched = false;
    el.addEventListener('blur', function () { if (el.value.trim()) { touched = true; show(el, r[1](el.value)); } });
    el.addEventListener('input', function () { if (touched) show(el, r[1](el.value)); });
  });
  var priv = f.elements.privacy;
  priv.addEventListener('change', function () { if (priv.checked) show(priv, ''); });
  var btn = f.querySelector('.go'), note = f.querySelector('.fsend'), sending = false;
  f.addEventListener('submit', function (e) {
    e.preventDefault(); if (sending) return; note.textContent = '';
    var first = null;
    rules.forEach(function (r) { var el = f.elements[r[0]]; if (!show(el, r[1](el.value)) && !first) first = el; });
    if (!show(priv, priv.checked ? '' : MSG.privacy) && !first) first = priv;
    if (first) { first.focus(); return; }
    if (f.elements.website_url.value) { location.href = '/lectures/thanks/'; return; }
    var p = f.querySelector('input[name=participants]:checked');
    var payload = {
      token: TOKEN, kind: 'lectures', form: 'הרצאות וסדנאות - עמוד',
      first_name: f.elements.firstName.value.trim().slice(0, 60), last_name: f.elements.lastName.value.trim().slice(0, 60),
      phone: normPhone(f.elements.phone.value), email: f.elements.email.value.trim().slice(0, 254),
      officeName: f.elements.officeName.value.trim().slice(0, 120), participants: p ? p.value : '',
      practiceArea: f.elements.practiceArea.value, city: f.elements.city.value.trim().slice(0, 60),
      privacy: 'כן', page: location.origin + location.pathname, referrer: document.referrer || '',
      utm_source: utm.utm_source || '', utm_medium: utm.utm_medium || '', utm_campaign: utm.utm_campaign || '', utm_term: utm.utm_term || '', utm_content: utm.utm_content || ''
    };
    sending = true; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    var ctl = ('AbortController' in window) ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    fetch(ENDPOINT, { method: 'POST', body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json().catch(function () { return { ok: true }; }); })
      .then(function (j) { if (j && j.error) throw new Error(j.error); if (window.gtag) gtag('event', 'generate_lead', { form: 'lectures' }); location.href = '/lectures/thanks/'; })
      .catch(function () { note.textContent = 'השליחה לא הצליחה. נסו שוב בעוד רגע.'; sending = false; btn.disabled = false; btn.removeAttribute('aria-busy'); })
      .then(function () { clearTimeout(tm); });
  });
  }
})();
