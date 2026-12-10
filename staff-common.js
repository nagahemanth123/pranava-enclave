/* PRID layouts · staff helpers shared by the map (index.html), the buyers page (staff.html) and the
   Token Patram (print.html). Ported from the Mythri Enclave app's staff-common.js; the API is per venture
   and cross-origin: base URL comes from data/site.json → "api" (e.g. https://prid-plots.pages.dev/api/ekam). */
(function () {
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } },
  };
  let BASE = '', KEY = 'prid.staff';
  // call once with data/site.json; staff mode exists only when it carries an "api" base URL
  function init(cfg) { BASE = String((cfg && cfg.api) || '').replace(/\/+$/, ''); KEY = 'prid.staff.' + ((cfg && cfg.id) || 'site'); return !!BASE; }
  const enabled = () => !!BASE;
  const url = p => BASE + '/' + String(p).replace(/^\/+/, '');
  function staff() { try { const s = JSON.parse(store.get(KEY) || 'null'); return s && s.name && s.code ? s : null; } catch (e) { return null; } }
  function setStaff(s) { store.set(KEY, s ? JSON.stringify({ name: s.name, code: s.code }) : null); }
  const cleanName = v => String(v || '').trim().replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').slice(0, 40);

  async function login(name, code) {
    let r, j = {};
    try { r = await fetch(url('login'), { method: 'POST', cache: 'no-store', headers: { 'x-staff-code': code } }); j = await r.json().catch(() => ({})); }
    catch (e) { throw new Error('No connection. Check the internet and try again.'); }
    if (!r.ok || !j.ok) throw new Error(j.error || (r.status === 429 ? 'Too many wrong tries. Try again in 15 minutes.' : 'Login failed. Try again.'));
    setStaff({ name, code }); return true;
  }
  // signed-in call: GET when no body, POST with { ...body, by } otherwise. 401 clears the session.
  async function call(path, opts = {}) {
    const st = staff(); if (!st) { const e = new Error('Log in as staff first.'); e.status = 401; throw e; }
    let r, j = {};
    try {
      r = await fetch(url(path), {
        method: opts.body ? 'POST' : 'GET', cache: 'no-store',
        headers: { 'content-type': 'application/json', 'x-staff-code': st.code, 'x-staff-name': st.name },
        body: opts.body ? JSON.stringify({ ...opts.body, by: st.name }) : undefined,
      });
      j = await r.json().catch(() => ({}));
    } catch (e) { throw new Error('No connection. Check the internet and try again.'); }
    if (r.status === 401) { setStaff(null); const e = new Error('Your staff login has expired. Please log in again.'); e.status = 401; throw e; }
    if (!r.ok || !j.ok) { const e = new Error(j.error || 'Something went wrong. Try again.'); e.status = r.status; throw e; }
    return j;
  }
  const api = (path, opts) => call('staff/' + path, opts);
  async function plots(ms = 8000) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try { const r = await fetch(url('plots'), { cache: 'no-store', signal: ac.signal }); if (!r.ok) throw new Error('plots ' + r.status); return await r.json(); }
    finally { clearTimeout(t); }
  }
  async function receipt(id) {
    const r = await fetch(url('receipt/' + encodeURIComponent(id)), { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || 'Receipt not found.');
    return j;
  }

  const inr = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = n => n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  const three = n => (n >= 100 ? ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? two(n % 100) : '');
  function words(amount) {
    let n = Math.round(Number(amount) || 0); if (!n) return '';
    const parts = [];
    const cr = Math.floor(n / 1e7); n %= 1e7; const lk = Math.floor(n / 1e5); n %= 1e5; const th = Math.floor(n / 1e3); n %= 1e3;
    if (cr) parts.push((cr >= 100 ? three(cr) : two(cr)) + ' Crore');
    if (lk) parts.push(two(lk) + ' Lakh'); if (th) parts.push(two(th) + ' Thousand'); if (n) parts.push(three(n));
    return 'Rupees ' + parts.join(' ') + ' Only';
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = iso => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}-${m}-${y}`; };
  const today = () => { const t = new Date(); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 10); };
  const daysTo = iso => iso ? Math.round((new Date(iso + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5) : null;
  function money(b, pays) {
    const total = Math.round((Number(b.rate) || 0) * (Number(b.cents) || 0));
    const paid = (pays || []).reduce((a, p) => a + (Number(p.amount) || 0), 0);
    return { total, paid, balance: Math.max(0, total - paid) };
  }
  function dueState(b, pays) {
    const { balance } = money(b, pays); const d = daysTo(b.due_date);
    if (!balance || d === null) return null;
    if (d < 0) return { level: 'over', text: `Overdue by ${-d} day${d === -1 ? '' : 's'}` };
    if (d <= 7) return { level: 'soon', text: d === 0 ? 'Due today' : `Due in ${d} day${d === 1 ? '' : 's'}` };
    return null;
  }
  function ago(iso) {
    if (!iso) return ''; const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return fmtDate(String(iso).slice(0, 10));
  }
  // phone may be empty: then WhatsApp opens on the contact picker with the text ready
  function waLink(phone, text) { let p = String(phone || '').replace(/[^\d]/g, ''); if (p.length === 10) p = '91' + p; return `https://wa.me/${p}?text=${encodeURIComponent(text)}`; }
  // the buyer's own receipt link, in the venture's root folder (also from /<repo>/admin/)
  const receiptUrl = shareId => new URL(location.pathname.replace(/\/admin\/(index\.html)?$/, '/').replace(/[^/]*$/, '') + 'print.html?r=' + encodeURIComponent(shareId), location.origin).href;
  function receiptText(cfg, b, pays) {
    const m = money(b, pays), who = (cfg.contacts && cfg.contacts[0]) || [];
    return `Hello ${b.buyer},\nToken receipt no. ${b.receipt} for Plot ${b.no} at ${cfg.name}.\nTotal: ${inr(m.total)} · Paid: ${inr(m.paid)} · Balance: ${inr(m.balance)}${b.due_date ? `\nFull payment due by ${fmtDate(b.due_date)}` : ''}\nYour receipt: ${receiptUrl(b.share_id)}\n- Prudhvi Raj Infra Developers${who[1] ? ', ' + who[1] : ''}`;
  }
  function reminderText(cfg, b, pays) {
    const m = money(b, pays), who = (cfg.contacts && cfg.contacts[0]) || [];
    return `Hello ${b.buyer},\nA reminder for Plot ${b.no} at ${cfg.name}: balance ${inr(m.balance)} is due by ${fmtDate(b.due_date)}.\n- Prudhvi Raj Infra Developers${who[1] ? ', ' + who[1] : ''}`;
  }
  const MODES = ['Cash', 'UPI', 'Cheque', 'Bank transfer', 'Other'];

  window.PRID = { store, init, enabled, staff, setStaff, cleanName, login, call, api, plots, receipt, inr, words, esc, fmtDate, today, daysTo, money, dueState, ago, waLink, receiptUrl, receiptText, reminderText, MODES };
})();
