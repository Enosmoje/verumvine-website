/* VerumVine website – menu, flying angels, forms. No libraries needed. */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const ENDPOINT = (window.VERUMVINE || {}).formEndpoint || '';
  const pageOpened = Date.now();

  // ---------- Year in the footer ----------
  $$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });

  // ---------- Toasts ----------
  function toast(message, kind = 'info') {
    const box = $('#toast-container');
    if (!box) return;
    const t = document.createElement('div');
    t.className = 'toast-enter pointer-events-auto bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2.5 border '
      + (kind === 'error' ? 'border-red-400/60' : 'border-sky-400/40');
    const dot = document.createElement('span');
    dot.className = 'w-2 h-2 shrink-0 rounded-full ' + (kind === 'error' ? 'bg-red-400' : 'bg-sky-400');
    const text = document.createElement('span');
    text.textContent = message;
    t.append(dot, text);
    box.appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 4000);
  }
  $$('[data-toast]').forEach((b) => b.addEventListener('click', () => toast(b.dataset.toast)));

  // ---------- Mobile menu ----------
  const menuBtn = $('#mobile-menu-btn');
  const menu = $('#mobile-menu');
  if (menuBtn && menu) {
    const setOpen = (open) => {
      menu.classList.toggle('hidden', !open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };
    menuBtn.addEventListener('click', () => setOpen(menu.classList.contains('hidden')));
    $$('.mobile-link', menu).forEach((a) => a.addEventListener('click', () => setOpen(false)));
  }

  // ---------- Highlight the section in view ----------
  const links = $$('.nav-link');
  if (links.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((l) => l.classList.toggle('active-link', l.getAttribute('href') === '#' + e.target.id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach((s) => io.observe(s));
  }

  // ---------- Sample prayer wall ----------
  $$('[data-pray]').forEach((btn) => btn.addEventListener('click', () => {
    if (btn.dataset.prayed) return;
    const count = $('[data-count]', btn.closest('article'));
    if (count) count.textContent = String(parseInt(count.textContent, 10) + 1);
    btn.dataset.prayed = '1';
    btn.textContent = '✓ Prayed';
    btn.classList.add('!bg-vine-navy');
    toast('Thank you for standing in prayer!');
  }));

  // ---------- Waitlist pop-up ----------
  const modal = $('#waitlist-modal');
  let lastFocus = null;
  function openModal() {
    if (!modal) return;
    lastFocus = document.activeElement;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('input[name="name"]', modal)?.focus(), 50);
  }
  function closeModal() {
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
    lastFocus?.focus?.();
  }
  $$('[data-open-waitlist]').forEach((b) => b.addEventListener('click', openModal));
  if (location.hash === '#waitlist' && modal) setTimeout(openModal, 400);
  $$('[data-close-waitlist]').forEach((b) => b.addEventListener('click', closeModal));
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) closeModal(); });

  // ---------- Sending forms ----------
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  async function send(kind, form, extra = {}) {
    const fd = new FormData(form);
    const payload = {
      kind,
      name: String(fd.get('name') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      message: String(fd.get('message') || '').trim(),
      inquiry_type: fd.get('inquiry_type') || undefined,
      consent: fd.get('consent') === 'on',
      company: String(fd.get('company') || ''),           // honeypot: people never fill this
      elapsed: Date.now() - pageOpened,
      page: location.pathname,
      ...extra,
    };
    if (!ENDPOINT || ENDPOINT.includes('YOUR-PROJECT-REF')) throw new Error('The form is not connected yet. Please try again later.');
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }

  function wire(form, kind, { validate, extra, onDone } = {}) {
    if (!form) return;
    const err = $('.form-error', form);
    const btn = $('button[type="submit"]', form);
    const label = $('[data-label]', btn);
    const showError = (m) => { if (err) { err.textContent = m; err.classList.remove('hidden'); } };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err?.classList.add('hidden');
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      const email = String(fd.get('email') || '').trim();
      if (form.elements.name && form.elements.name.required && name.length < 2) return showError('Please enter your name.');
      if (!EMAIL.test(email)) return showError('Please enter a valid email address.');
      if (form.elements.message && form.elements.message.required && String(fd.get('message') || '').trim().length < 5) return showError('Please write a short message.');
      if (form.elements.consent && !form.elements.consent.checked) return showError('Please tick the box to let us keep your details.');
      const problem = validate?.(fd);
      if (problem) return showError(problem);
      const before = label?.textContent;
      btn.disabled = true;
      if (label) label.textContent = 'Sending…';
      try {
        const data = await send(kind, form, extra?.(fd));
        onDone ? onDone(data, fd) : toast('Thank you! Your message was received.');
        form.reset();
        form.dispatchEvent(new Event('change'));
      } catch (ex) {
        showError(ex.message);
      } finally {
        btn.disabled = false;
        if (label) label.textContent = before;
        updatePartnerButton();
      }
    });
  }

  wire($('#contact-form'), 'contact', { onDone: () => toast('Message received! We will reply by email soon.') });
  wire($('#waitlist-form'), 'waitlist', { onDone: () => { closeModal(); toast('Welcome! You are on the VerumVine early access list.'); } });
  wire($('#deletion-form'), 'deletion', {
    onDone: () => {
      const form = $('#deletion-form');
      form?.classList.add('hidden');
      $('#deletion-done')?.classList.remove('hidden');
    },
  });

  // ---------- Partner with us ----------
  const pForm = $('#partner-form');
  const customWrap = $('#custom-amount-wrap');
  const customInput = $('#custom-amount');
  const money = (n) => 'R' + Number(n).toLocaleString('en-ZA');

  function partnerAmount() {
    if (!pForm) return null;
    const choice = pForm.querySelector('input[name="amount_choice"]:checked')?.value;
    if (choice === 'custom') {
      const v = Math.round(Number(customInput?.value));
      return Number.isFinite(v) && v > 0 ? v : null;
    }
    return Number(choice);
  }
  function partnerFrequency() {
    return pForm?.querySelector('input[name="frequency"]:checked')?.value || 'once';
  }
  function updatePartnerButton() {
    if (!pForm) return;
    const custom = pForm.querySelector('input[name="amount_choice"]:checked')?.value === 'custom';
    customWrap?.classList.toggle('hidden', !custom);
    const label = $('button[type="submit"] [data-label]', pForm);
    if (!label || label.textContent === 'Sending…') return;
    const a = partnerAmount();
    const f = partnerFrequency() === 'monthly' ? 'every month' : 'once-off';
    label.textContent = a ? `Continue – ${money(a)} ${f}` : 'Continue';
  }
  pForm?.addEventListener('change', updatePartnerButton);
  customInput?.addEventListener('input', updatePartnerButton);
  pForm?.querySelectorAll('input[name="amount_choice"]').forEach((r) => r.addEventListener('change', () => {
    if (r.value === 'custom' && r.checked) setTimeout(() => customInput?.focus(), 30);
  }));

  wire(pForm, 'partner', {
    validate: () => {
      const a = partnerAmount();
      if (!a) return 'Please choose or type an amount.';
      if (a < 10) return 'The smallest gift is R10.';
      if (a > 1000000) return 'For gifts over R1 000 000, please contact us.';
      return null;
    },
    extra: () => ({ amount_rands: partnerAmount(), frequency: partnerFrequency() }),
    onDone: (data) => showPartnerResult(data),
  });
  updatePartnerButton();

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function copyRow(label, value) {
    const row = el('div', 'flex items-center justify-between gap-3 py-2 border-b border-slate-100 last:border-0');
    const left = el('div', '');
    left.append(el('div', 'text-xs uppercase font-bold text-slate-500', label), el('div', 'font-semibold text-slate-900 break-all', value));
    const b = el('button', 'shrink-0 text-xs font-bold text-vine-blue bg-sky-50 hover:bg-sky-100 px-3 py-1.5 rounded-lg', 'Copy');
    b.type = 'button';
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(value); b.textContent = 'Copied'; setTimeout(() => (b.textContent = 'Copy'), 1500); }
      catch { toast('Could not copy – please select and copy it yourself.', 'error'); }
    });
    row.append(left, b);
    return row;
  }
  function showPartnerResult(d) {
    const box = $('#partner-result');
    if (!box) return;
    box.replaceChildren();
    const monthly = d.frequency === 'monthly';
    box.append(
      el('div', 'text-xs font-bold uppercase tracking-wider text-amber-700', 'Thank you for partnering with us'),
      el('h3', 'text-2xl font-extrabold text-vine-navy mt-1', `${money(d.amount_rands)} ${monthly ? 'every month' : 'once-off'}`),
      el('p', 'text-slate-600 mt-2', monthly
        ? 'Please set up a monthly scheduled payment (or stop order) in your banking app, using the details and reference below.'
        : 'Please make an EFT using the details below. Use your reference so we can match your gift to you.'),
    );
    const card = el('div', 'mt-5 bg-slate-50 rounded-2xl border border-slate-200 px-4');
    card.append(copyRow('Your reference', d.reference));
    const bank = d.bank;
    if (bank && bank.account_number) {
      if (bank.bank_name) card.append(copyRow('Bank', bank.bank_name));
      if (bank.account_name) card.append(copyRow('Account name', bank.account_name));
      card.append(copyRow('Account number', bank.account_number));
      if (bank.branch_code) card.append(copyRow('Branch code', bank.branch_code));
      if (bank.account_type) card.append(copyRow('Account type', bank.account_type));
      if (bank.swift_code) card.append(copyRow('SWIFT (from outside South Africa)', bank.swift_code));
    }
    box.append(card);
    if (!(bank && bank.account_number)) {
      box.append(el('p', 'mt-4 text-sm text-slate-600', 'We will email you our banking details shortly. Please keep your reference.'));
    }
    if (d.paypal_url && !monthly) {
      const a = el('a', 'inline-flex mt-5 px-5 py-2.5 rounded-xl bg-[#FFC439] text-slate-900 font-bold text-sm hover:brightness-95', 'Give with PayPal instead');
      a.href = d.paypal_url; a.target = '_blank'; a.rel = 'noopener';
      box.append(a);
    }
    box.append(el('p', 'mt-5 text-xs text-slate-500', 'We have saved your pledge. You can stop a monthly gift at any time in your banking app.'));
    box.classList.remove('hidden');
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.focus({ preventScroll: true });
  }

  // ---------- Flying angels ----------
  const sky = $('#angel-sky');
  if (sky) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const base = Math.max(150, Math.min(300, window.innerWidth * 0.3));
    const flights = [
      { top: 6, size: 1.0, dur: 46, start: 0.15, rtl: false, beat: 1.7, light: true },
      { top: 24, size: 0.8, dur: 56, start: 0.65, rtl: true, beat: 2.1, light: false },
      { top: 44, size: 1.1, dur: 50, start: 0.4, rtl: false, beat: 1.9, light: true },
      { top: 63, size: 0.85, dur: 60, start: 0.05, rtl: true, beat: 2.3, light: false },
      { top: 80, size: 0.95, dur: 54, start: 0.85, rtl: false, beat: 1.8, light: true },
    ];
    flights.forEach((f) => {
      const w = Math.round(base * f.size);
      const a = el('div', 'angel' + (f.rtl ? ' rtl' : ''));
      a.style.cssText = `--w:${w}px;--dur:${f.dur}s;--delay:${-(f.start * f.dur).toFixed(1)}s;--beat:${f.beat / 2}s;top:${f.top}%;`
        + (reduce ? `transform:translateX(${Math.round(f.start * (window.innerWidth - w))}px);` : '');
      const inner = el('div', 'angel-inner');
      const img = (src, cls) => { const i = el('img', cls); i.src = src; i.alt = ''; i.decoding = 'async'; i.loading = 'lazy'; return i; };
      inner.append(img('/assets/angel-wing-left.png', 'wing-l'), img('/assets/angel-wing-right.png', 'wing-r'), img('/assets/angel-body.png', 'body'));
      if (f.light) inner.append(img('/assets/angel-light.png', 'angel-light'));
      a.append(inner);
      sky.append(a);
    });
  }
})();
