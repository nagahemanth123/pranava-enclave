// PRID layouts · 2D live plot map. One app, many sites: per-site settings in data/site.json,
// geometry in data/layout.json (scan pixels, y down), statuses in data/plots-live.json.
// Derived from the Mythri Enclave app's 2D plan + UI (no three.js).

/* ================= constants ================= */
const DATA = { site: 'data/site.json', layout: 'data/layout.json', live: 'data/plots-live.json' };
const LIVE_EVERY = 60000;
const FACING_ON = true, FACING_NOTE_ON = true;
const sqyd = c => Math.round(c * 48.4).toLocaleString('en-IN'), sqft = c => Math.round(c * 435.6).toLocaleString('en-IN');
const STATUS_LABEL = { available: 'Available', hold: 'On hold', sold: 'Sold' };
const STATUS_LINE = { available: 'Open for enquiry', hold: 'Held for a buyer. Ask to be told if it opens up.', sold: 'This plot is sold.' };
const BANDS = { s: 'Under 5 cents', m: '5 to 7 cents', l: '7 cents and above' };
const DIR8 = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const qs = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const isDesk = () => innerWidth >= 900;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const cents = c => (Math.round(c * 100) / 100).toFixed(2);
const band = c => c < 5 ? 's' : c < 7 ? 'm' : 'l';
const natKey = no => { const m = /^(\d+)(.*)$/.exec(no); return m ? +m[1] * 10 + (m[2] ? 1 : 0) : 99999; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ================= site config ================= */
let SITECFG = null;
const waLink = t => `https://wa.me/${SITECFG.wa}?text=${encodeURIComponent(t)}`;
const MSG = {
  plot: no => `Hi, I'm interested in Plot ${no} at ${SITECFG.name}. Please share the price and details.`,
  gen: () => `Hi, I'm interested in plots at ${SITECFG.name}. Please share availability and price.`,
};
const telOf = n => '+91' + String(n).replace(/\D/g, '').slice(-10);
const lead = () => (SITECFG.contacts && SITECFG.contacts[0]) || ['', ''];

/* ================= loader ================= */
function progress(p, step) { $('#bar').style.width = Math.round(p * 100) + '%'; if (step) $('#ldStep').textContent = step; }
function loadFailed() {
  progress(0, "We couldn't load the plan. Check your connection and try again.");
  const b = $('#ldRetry'); b.hidden = false; b.onclick = () => location.reload();
}

/* ================= 2D geometry ================= */
const area = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p.x * q.y - q.x * p.y; } return a / 2; };
function centroid(P) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], k = p.x * q.y - q.x * p.y; a += k; cx += (p.x + q.x) * k; cy += (p.y + q.y) * k; }
  a /= 2; return Math.abs(a) < 1e-6 ? { x: P[0].x, y: P[0].y } : { x: cx / (6 * a), y: cy / (6 * a) };
}
function clean(P) {
  const out = [];
  for (const p of P) { const l = out[out.length - 1]; if (!l || Math.hypot(p.x - l.x, p.y - l.y) > 0.15) out.push(p); }
  if (out.length > 3 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) < 0.15) out.pop();
  return out;
}
function inPoly(p, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
const outwardN = (P, i) => { const s = Math.sign(area(P)) || 1, a = P[i], b = P[(i + 1) % P.length]; let dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; return { x: dy / l * s, y: -dx / l * s }; };
const rotV = (v, rad) => { const c = Math.cos(rad), s = Math.sin(rad); return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }; };

/* ================= state ================= */
const S = { status: {}, sel: null, filt: { band: new Set(), face: new Set(), avail: false, q: '' }, liveAt: null, liveOk: false };
let SITE, plots = [], byNo = {};

/* ================= boot ================= */
async function boot() {
  progress(.12, 'Reading the layout');
  const fontP = Promise.race([Promise.all([document.fonts.load('600 100px "Anek Latin"'), document.fonts.load('500 14px "Anek Latin"')]), new Promise(r => setTimeout(r, 2500))]);
  const liveP = loadLive();
  let cfg, L;
  try { [cfg, L] = await Promise.all([getJSON(DATA.site, 10000, 'no-cache'), getJSON(DATA.layout, 15000, 'no-cache')]); }
  catch (e) { console.error(e); loadFailed(); return; }
  SITECFG = cfg; applySite();
  progress(.45, 'Drawing the plots');
  buildData(L);
  await fontP; progress(.65, 'Setting the type');
  await Promise.race([liveP, new Promise(r => setTimeout(r, 2200))]);
  progress(.85, 'Checking plot status');
  initUI();
  showPlan();
  progress(1, 'Ready');
  const ld = $('#loader');
  setTimeout(() => ld.classList.add('out'), 160);
  setTimeout(() => { ld.style.display = 'none'; }, 800);
  const deep = qs.get('plot');
  if (deep) { const no = deep.toUpperCase(); if (byNo[no]) setTimeout(() => select(no, { fly: true }), 450); else msg(`There's no Plot ${deep} on this plan. Check the number and try again.`); }
  setInterval(loadLive, LIVE_EVERY);
}
function applySite() {
  const c = SITECFG;
  document.title = `${c.name} · Plot map · Prudhvi Raj Infra Developers`;
  const md = document.querySelector('meta[name="description"]'); if (md) md.content = `Every plot at ${c.name} with its live status, size and facing. Prudhvi Raj Infra Developers.`;
  $('#siteName').textContent = c.name; $('#ldName').textContent = c.name;
  $('#contacts').innerHTML = (c.contacts || []).map(([n, ph]) => `<li><span>${esc(n)}</span><a href="tel:${telOf(ph)}">${esc(ph)}</a></li>`).join('');
  const [ln, lp] = lead(); $('#enqWho').textContent = [ln, lp].filter(Boolean).join(' · ');
  // tabs + teasers: Amenities always; Nearby only when the site config carries it
  const near = !!c.nearby, am = c.amenities || [];
  $('#tb-near').hidden = !near;
  $('#tb-site').hidden = !am.length;
  const T = [];
  if (am.length) T.push(`<button type="button" class="teaser" data-go="site" aria-label="See all amenities"><img src="assets/am-${esc(am[0][0])}.webp" alt="" width="60" height="42"><span class="tz-t"><b>Amenities</b><em>${esc(c.teaser || (am.length > 1 ? `${am.length} features ›` : '30 ft roads ›'))}</em></span></button>`);
  if (near) { const t = c.nearby.teaser || {}; T.push(`<button type="button" class="teaser" data-go="near" aria-label="See nearby landmarks">${t.img ? `<img src="assets/${esc(t.img)}" alt="" width="60" height="42">` : ''}<span class="tz-t"><b>Nearby</b><em>${esc(t.line || 'Landmarks ›')}</em></span></button>`); }
  $('#teasers').innerHTML = T.join(''); $('#teasers').classList.toggle('one', T.length === 1);
}

/* ================= live statuses ================= */
const norm = s => { s = String(s || '').toLowerCase().trim(); return s === 'sold' ? 'sold' : (s === 'hold' || s === 'on hold' || s === 'onhold' || s.startsWith('block')) ? 'hold' : 'available'; };
async function getJSON(url, ms, cache = 'no-store') {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { cache, signal: ac.signal }); if (!r.ok) throw new Error(url + ' ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
async function loadLive() {
  let data = null;
  try { data = await getJSON(DATA.live, 8000); } catch (e) { data = null; }
  if (!data) { S.liveOk = false; if (S.liveAt) liveLine(); return; }
  const next = {}; for (const p of data.plots || []) next[String(p.no).toUpperCase()] = norm(p.status);
  S.liveOk = true; S.liveAt = new Date();
  const changed = JSON.stringify(next) !== JSON.stringify(S.statusRaw || {});
  S.statusRaw = next;
  if (plots.length && changed) { for (const p of plots) p.status = next[p.no] || 'available'; onStatusChange(); }
  liveLine();
}
function liveLine() {
  const el = $('#live'); if (!el || !S.liveAt || !SITECFG) return;
  const t = S.liveAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  el.textContent = S.liveOk ? `Updated ${t}` : 'Last saved plan';
  el.classList.toggle('stale', !S.liveOk);
  let fm = $('#feedmsg');
  if (!S.liveOk) { if (!fm) { fm = document.createElement('p'); fm.id = 'feedmsg'; fm.className = 'qmsg'; fm.style.cssText = 'padding:0 16px 6px;color:var(--muted)'; $('.counts').after(fm); } fm.innerHTML = `Showing the last saved plan. Ask us on <a href="${waLink(MSG.gen())}" target="_blank" rel="noopener">WhatsApp</a> for the latest status.`; }
  else if (fm) fm.remove();
}
function onStatusChange() { applyFilters(); counts(); if (S.sel) renderCard(); updateEnquire(); }

/* ================= data → plan (metres, y down) ================= */
function buildData(L) {
  const k = +L.mPerPx || 0.1, rot = (+L.rotateDeg || 0) * Math.PI / 180;
  const W = q => ({ x: q[0] * k, y: q[1] * k });
  const B = clean(L.boundary.map(W));
  const blocks = (L.blocks || []).map(b => clean(b.map(W))).filter(b => b.length >= 3);
  const raw = L.plots.map(p => ({ no: String(p.no).toUpperCase().trim(), cents: +p.cents || 0, poly: clean(p.pts.map(W)) })).filter(p => p.poly.length >= 3);
  // road = inside the boundary, outside every plot and block
  // roads outside the site boundary that plots front onto (e.g. East Road), drawn as road and counted for facing
  const outRoads = (L.outRoads || []).map(r => clean(r.pts.map(W))).filter(r => r.length >= 3);
  const inRoad = q => (inPoly(q, B) && !blocks.some(b => inPoly(q, b)) && !raw.some(r => inPoly(q, r.poly))) || outRoads.some(o => inPoly(q, o));
  const roads = (L.roads || []).map(r => ({ label: r.label, a: W(r.a), b: W(r.b) }));
  SITE = { k, rot, B, blocks, roads, inRoad, outRoads };

  plots = []; byNo = {};
  for (const p of raw) {
    const poly = p.poly;
    // road-facing edges: outward side (sampled at 25/50/75 %, 2.2 m and 5.5 m out) is road, so a thin
    // tracing gap against the boundary or a neighbour never reads as a road. Front = the longest of them.
    const fronts = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], n = outwardN(poly, i), l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l <= 2) return;
      let hits = 0; for (const t of [.25, .5, .75]) { const at = d => ({ x: a.x + (b.x - a.x) * t + n.x * d, y: a.y + (b.y - a.y) * t + n.y * d }); if (inRoad(at(2.2)) && inRoad(at(5.5))) hits++; }
      if (hits >= 2) fronts.push({ i, l, n });
    });
    fronts.sort((x, y) => y.l - x.l);
    const toDir = n => { const s = rotV(n, rot), brg = ((Math.atan2(s.x, -s.y) * 180 / Math.PI) + 360) % 360; return { brg, dir: DIR8[Math.round(brg / 45) % 8] }; };
    const dirs = fronts.map(f => toDir(f.n).dir).filter((d, i, a) => a.indexOf(d) === i);
    const corner = dirs.length >= 2 && fronts.length >= 2 && (() => { const a = fronts[0].n, b = fronts[1].n; return Math.abs(a.x * b.x + a.y * b.y) < .5; })();
    const rec = {
      i: plots.length, no: p.no, cents: p.cents, poly, c: centroid(poly), bearing: fronts.length ? toDir(fronts[0].n).brg : null,
      facing: dirs.length ? dirs.slice(0, 2).join(' & ') : 'check', dirs, corner, band: band(p.cents),
      status: (S.statusRaw || {})[p.no] || 'available', dim: 0,
    };
    plots.push(rec); byNo[rec.no] = rec;
  }
  plots.sort((a, b) => natKey(a.no) - natKey(b.no)); plots.forEach((p, i) => p.i = i);
}

/* ================= select ================= */
function select(no, { fly = 'ifhidden' } = {}) {
  const p = byNo[no]; if (!p) return;
  S.sel = no;
  $('#panel').classList.remove('peek'); renderCard(); updateEnquire(); renderList(); setParam('plot', no);
  planPaint(); requestAnimationFrame(() => planFocus(p, fly === true));
}
function deselect() {
  if (!S.sel) return; S.sel = null;
  renderCard(); updateEnquire(); renderList(); setParam('plot', null); planPaint();
}

/* ================= filters, list, counts ================= */
const faceWords = f => String(f || '').split(/[\s&-]+/).filter(Boolean);
function matches(p) {
  const f = S.filt;
  if (f.band.size && !f.band.has(p.band)) return false;
  if (FACING_ON && f.face.size) { const w = faceWords(p.facing); let ok = false; for (const v of f.face) { if (v === 'Corner' ? p.corner : (p.facing !== 'check' && w.includes(v))) ok = true; } if (!ok) return false; }
  if (f.avail && p.status !== 'available') return false;
  if (f.q && !p.no.startsWith(f.q.toUpperCase())) return false;
  return true;
}
const filtActive = () => S.filt.band.size || S.filt.face.size || S.filt.avail || S.filt.q;
function applyFilters() {
  const act = filtActive(); let n = 0, na = 0;
  for (const p of plots) { const m = !act || matches(p); p.dim = m ? 0 : 1; if (m && act) { n++; if (p.status === 'available') na++; } }
  planPaint(); renderList();
  const ml = $('#matchLine');
  if (!act) ml.textContent = '';
  else if (!n) ml.innerHTML = `No plots match right now. Try another size or facing, or ask us on <a href="${waLink(MSG.gen())}" target="_blank" rel="noopener">WhatsApp</a>.`;
  else ml.textContent = `${n} plot${n === 1 ? '' : 's'} match · ${na} available now`;
  const fc = S.filt.band.size + S.filt.face.size + (S.filt.avail ? 1 : 0); $('#filtBtn').innerHTML = fc ? `Filters <em>${fc}</em>` : 'Filters';
  optCounts();
}
function optCounts() {
  const base = p => !S.filt.avail || p.status === 'available';
  for (const k of Object.keys(BANDS)) { $(`[data-n="${k}"]`).textContent = plots.filter(p => base(p) && p.band === k).length; $(`[data-group="band"] [data-v="${k}"]`).hidden = !plots.some(p => p.band === k); }
  for (const k of ['North', 'South', 'East', 'West']) { $(`[data-n="${k}"]`).textContent = plots.filter(p => base(p) && p.facing !== 'check' && faceWords(p.facing).includes(k)).length; $(`[data-group="face"] [data-v="${k}"]`).hidden = !plots.some(p => faceWords(p.facing).includes(k)); }
  $('[data-n="Corner"]').textContent = plots.filter(p => base(p) && p.corner).length; $('[data-group="face"] [data-v="Corner"]').hidden = !plots.some(p => p.corner);
}
function counts() {
  const c = { available: 0, hold: 0, sold: 0 }; plots.forEach(p => c[p.status]++);
  $('#nA').textContent = c.available; $('#nH').textContent = c.hold; $('#nS').textContent = c.sold; $('#ctH').hidden = !c.hold;
}
function facingText(p) {
  if (p.facing === 'check') return 'Facing shared on enquiry';
  const parts = p.dirs.slice(0, 2);
  const OPP = { North: 'South', South: 'North', East: 'West', West: 'East', 'North-East': 'South-West', 'South-West': 'North-East', 'North-West': 'South-East', 'South-East': 'North-West' };
  if (parts.length === 2 && OPP[parts[0]] === parts[1]) return `Two roads · ${parts.join(' & ')}`;
  if (p.corner) return `Corner · ${parts.join(' & ')} facing`;
  return `${parts[0]} facing`;
}
function renderList() {
  const act = filtActive();
  const RK = { available: 0, hold: 1, sold: 2 };
  const list = [...plots].sort((a, b) => act ? ((a.dim - b.dim) || natKey(a.no) - natKey(b.no)) : (RK[a.status] - RK[b.status]) || natKey(a.no) - natKey(b.no));
  const nOf = st => plots.filter(q => q.status === st).length; let lastSt = null; $('#list').classList.toggle('grouped', !act);
  $('#list').innerHTML = list.map(p => `${!act && p.status !== lastSt ? `<li class="sec">${STATUS_LABEL[(lastSt = p.status)]}<span>${nOf(p.status)}</span></li>` : ''}<li class="${p.dim ? 'dim' : ''}${p.no === S.sel ? ' on' : ''}"><button type="button" data-no="${esc(p.no)}" aria-label="Plot ${esc(p.no)}, ${cents(p.cents)} cents, ${STATUS_LABEL[p.status]}"><span class="no ${p.status}">${esc(p.no)}</span><span class="tx"><b>Plot ${esc(p.no)}</b><span class="meta">${cents(p.cents)} cents${FACING_ON ? ' · ' + (p.facing === 'check' ? 'facing on enquiry' : facingText(p)) : ''}</span></span><span class="st ${p.status}">${STATUS_LABEL[p.status]}</span></button></li>`).join('');
}
function similar(p) {
  return plots.filter(q => q !== p && q.status === 'available' && q.band === p.band).map(q => ({ q, d: Math.hypot(q.c.x - p.c.x, q.c.y - p.c.y) })).sort((a, b) => a.d - b.d).slice(0, 4).map(x => x.q);
}

/* ================= card ================= */
let simOpen = false;
function renderCard() {
  const c = $('#card'), panel = $('#panel');
  if (!S.sel) { c.hidden = true; c.innerHTML = ''; panel.classList.remove('has-card'); simOpen = false; if (!isDesk() && tab !== 'plots') setTab('plots', { open: false }); return; }
  if (panel.classList.contains('peek')) return;
  const p = byNo[S.sel], sold = p.status === 'sold', sims = sold ? similar(p) : [], [ln, lp] = lead();
  const I_X = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const I_CALL = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6.6 3.5h2.6l1.4 4.1-2 1.4a11 11 0 0 0 6.4 6.4l1.4-2 4.1 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const I_SHARE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3.5v11M8 7.5l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 11H6.5a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 17.5 11h-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  c.innerHTML = `
    <div class="hd"><div><h2 class="num">Plot ${esc(p.no)}</h2>
      <p class="sub"><span class="pill ${p.status}"><i class="sw ${p.status}"></i>${STATUS_LABEL[p.status]}</span><span>${cents(p.cents)} cents</span></p></div>
      <button type="button" class="close" data-close aria-label="Close plot card">${I_X}</button></div>
    ${p.status === 'hold' ? `<p class="pline">${STATUS_LINE.hold}</p>` : ''}
    <div class="actions">${sold ? `<button type="button" class="solid" data-sim aria-expanded="${simOpen}">Show similar plots</button>` : `<a class="solid" target="_blank" rel="noopener" href="${waLink(MSG.plot(p.no))}">Enquire on WhatsApp${ln ? `<small>${esc(ln)}</small>` : ''}</a>`}
      ${lp ? `<a class="sq" href="tel:${telOf(lp)}">${I_CALL}Call</a>` : ''}<button type="button" class="sq" data-share>${I_SHARE}Share</button></div>
    ${sold && simOpen ? `<div class="sims" id="sims">${sims.length ? `<p>Available plots of a similar size, nearest first:</p><div class="row">${sims.map(q => `<button type="button" data-go="${esc(q.no)}">${esc(q.no)}<small>${cents(q.cents)} cents</small></button>`).join('')}</div>` : `<p>No plots match right now. Try another size or facing, or ask us on <a href="${waLink(MSG.gen())}" target="_blank" rel="noopener">WhatsApp</a>.</p>`}</div>` : ''}
    <div class="group">
      <div class="row"><div><p class="k">Area</p><p class="v">${cents(p.cents)} cents</p></div><p class="n">${sqyd(p.cents)} sq yd<br>${sqft(p.cents)} sq ft</p></div>
      ${FACING_ON ? `<div class="row"><div><p class="k">Facing</p><p class="v">${facingText(p)}</p></div></div>` : ''}
      ${sold ? '' : '<div class="row"><div><p class="k">Price</p><p class="v">On request</p></div></div>'}
    </div>
    ${FACING_ON && FACING_NOTE_ON ? '<p class="fnote">Facing is from the layout plan. Please confirm with our team.</p>' : ''}`;
  c.hidden = false; panel.classList.add('has-card'); panel.classList.remove('open');
  if (isDesk()) c.scrollIntoView({ block: 'nearest' }); else panel.scrollTop = 0;
}
function updateEnquire() {
  const e = $('#enquire'), p = S.sel ? byNo[S.sel] : null;
  // one Enquire element at a time: the card carries it while a plot is open
  e.style.display = p ? 'none' : '';
  e.href = p && p.status !== 'sold' ? waLink(MSG.plot(p.no)) : waLink(MSG.gen());
  e.querySelector('.e1').textContent = p && p.status !== 'sold' ? `Enquire about Plot ${p.no}` : 'Enquire on WhatsApp';
  if (p) document.documentElement.style.setProperty('--enqH', '0px'); else document.documentElement.style.removeProperty('--enqH');
  resize();
}
function resize() { const b = $('#brand'); if (b && isDesk()) document.documentElement.style.setProperty('--brandH', b.offsetHeight + 'px'); }

/* ================= amenities + nearby ================= */
// Amenities from site.json: [[imageId, title, subtitle]] → assets/am-<imageId>.webp.
// Nearby (off until site.json carries it): { directions:"lat,lng", landmarks:[[img,title,sub,dist,cls]],
//   groups:[[heading,[[icon,colourClass,title,sub,dist]]]], note:"", teaser:{img,line} }
const ico = (id, cls = 'ic') => `<svg class="${cls}" width="20" height="20" aria-hidden="true"><use href="#i-${esc(id)}"/></svg>`;
function renderInfo() {
  const row = ([i, t, sub]) => `<li class="tile"><span class="tv"><img src="assets/am-${esc(i)}.webp" alt="" width="120" height="84"></span><b>${esc(t)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</li>`;
  $('#infraList').innerHTML = (SITECFG.amenities || []).map(row).join('');
  const N = SITECFG.nearby; if (!N) return;
  if (N.directions) { const d = $('#dirBtn'); d.href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(N.directions); d.hidden = false; }
  const feat = (N.landmarks || []).map(([img, t, sub, d, k]) => `<div class="feat${k ? ' ' + esc(k) : ''}"><span class="fv"><img src="assets/${esc(img)}" alt="" width="88" height="64"></span><span class="gt"><b>${esc(t)}</b><span>${esc(sub)}</span><em class="fd">${esc(d)}</em></span></div>`).join('');
  $('#nearList').innerHTML = (feat ? `<h2 class="lh">Landmarks</h2>${feat}` : '') + (N.groups || []).map(([h, items]) => `<h2 class="lh">${esc(h)}</h2><ul class="grp near">${items.map(([i, c, t, sub, d]) =>
    `<li><span class="gi c-${esc(c)}">${ico(i)}</span><span class="gt"><b>${esc(t)}</b><span>${esc(sub)}</span></span><span class="gd">${esc(d)}</span></li>`).join('')}</ul>`).join('');
  $('#nearNote').textContent = N.note || '';
}
let tab = 'plots';
function setTab(t, { open = true } = {}) {
  const ok = { plots: true, site: !$('#tb-site').hidden, near: !$('#tb-near').hidden };
  if (!ok[t]) t = 'plots';
  tab = t;
  $$('.tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $('#tabPlots').hidden = t !== 'plots'; $('#tabSite').hidden = t !== 'site'; $('#tabNear').hidden = t !== 'near';
  $('#panel').dataset.tab = t;
  setParam('tab', t === 'plots' ? null : t);
  if (t !== 'plots' && open) openSheet(true);
  $('#panel').scrollTop = 0;
}

/* ================= UI wiring ================= */
// Phone sheet: swipe down (from the top of the sheet, or anywhere once the list is scrolled to the top) collapses it,
// swipe up on the collapsed sheet opens it, and a tap on the map collapses an open sheet.
function sheetGestures() {
  const p = $('#panel'); let y0 = null, top0 = 0, fromHead = false;
  p.addEventListener('touchstart', e => { if (isDesk() || p.classList.contains('has-card')) { y0 = null; return; } y0 = e.touches[0].clientY; top0 = p.scrollTop; fromHead = !!e.target.closest('.grab,.counts'); }, { passive: true });
  p.addEventListener('touchend', e => {
    if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null;
    const open = p.classList.contains('open');
    if (open && dy > 60 && (fromHead || (top0 <= 0 && p.scrollTop <= 0))) openSheet(false);
    else if (!open && dy < -40) openSheet(true);
  }, { passive: true });
  document.addEventListener('pointerdown', e => {
    if (isDesk() || !p.classList.contains('open') || p.classList.contains('has-card')) return;
    if (e.target.closest('#stage,#plan') && !e.target.closest('button,#top,.mapctl,.sheetbar')) openSheet(false);
  }, true);
}
function openSheet(on) { const p = $('#panel'); if (isDesk()) return; p.classList.toggle('open', on); if (!on) p.scrollTop = 0; $('#grab').setAttribute('aria-expanded', String(on)); if (!on && tab !== 'plots') setTab('plots', { open: false }); }
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 2600); }
function msg(t) { $('#qmsg').textContent = t; }
function setParam(k, v) { const u = new URL(location.href); if (v == null) u.searchParams.delete(k); else u.searchParams.set(k, v); history.replaceState(null, '', u); }
function initUI() {
  if (!FACING_ON) $('#facingSet').hidden = true;
  renderInfo(); $('#teasers').addEventListener('click', e => { const b = e.target.closest('.teaser'); if (b) setTab(b.dataset.go); });
  sheetGestures(); $('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  if (qs.get('tab')) setTab(qs.get('tab'), { open: !qs.get('plot') });
  $('#grab').addEventListener('click', () => { const p = $('#panel'); if (p.classList.contains('has-card')) { deselect(); return; } openSheet(!p.classList.contains('open')); });
  $('#filtBtn').addEventListener('click', () => {
    const f = $('#filters'), p = $('#panel');
    const on = (!isDesk() && !p.classList.contains('open')) ? true : f.hidden; // collapsed sheet: open it with filters showing
    f.hidden = !on; $('#filtBtn').setAttribute('aria-expanded', String(on)); if (on) openSheet(true);
  });
  $('#filters').addEventListener('click', e => {
    const b = e.target.closest('.opts button'); if (!b) return; const g = b.parentElement.dataset.group, set = S.filt[g], v = b.dataset.v;
    if (set.has(v)) set.delete(v); else set.add(v); b.setAttribute('aria-pressed', String(set.has(v))); applyFilters();
  });
  $('#availOnly').addEventListener('click', e => { S.filt.avail = !S.filt.avail; e.currentTarget.setAttribute('aria-pressed', String(S.filt.avail)); applyFilters(); });
  $('#clearF').addEventListener('click', () => { S.filt.band.clear(); S.filt.face.clear(); S.filt.avail = false; $$('.opts button').forEach(b => b.setAttribute('aria-pressed', 'false')); $('#availOnly').setAttribute('aria-pressed', 'false'); applyFilters(); });
  const q = $('#q');
  q.addEventListener('focus', () => openSheet(true));
  q.addEventListener('input', () => { S.filt.q = q.value.trim().replace(/^plot\s*/i, ''); msg(''); const ex = byNo[S.filt.q.toUpperCase()]; applyFilters(); if (ex && S.filt.q.length >= String(ex.no).length && !plots.some(p => p !== ex && p.no.startsWith(ex.no))) select(ex.no, { fly: true }); });
  q.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return; const v = S.filt.q.toUpperCase(); if (!v) return;
    if (byNo[v]) { select(v, { fly: true }); q.blur(); } else msg(`There's no Plot ${q.value.trim()} on this plan. Check the number and try again.`);
  });
  $('#list').addEventListener('click', e => { const b = e.target.closest('[data-no]'); if (b) select(b.dataset.no, { fly: true }); });
  $('#card').addEventListener('click', async e => {
    if (e.target.closest('[data-close]')) { deselect(); return; }
    if (e.target.closest('[data-sim]')) { simOpen = !simOpen; renderCard(); return; }
    const go = e.target.closest('[data-go]'); if (go) { simOpen = false; select(go.dataset.go, { fly: true }); return; }
    if (e.target.closest('[data-share]')) {
      const no = S.sel, url = location.origin + location.pathname + '?plot=' + encodeURIComponent(no);
      if (navigator.share && coarse) { try { await navigator.share({ title: `Plot ${no} · ${SITECFG.name}`, text: `Plot ${no} at ${SITECFG.name}`, url }); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); } catch (err) { const t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { } t.remove(); }
      toast(`Link copied. It opens on Plot ${no}.`);
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); setTab('plots', { open: false }); openSheet(true); q.focus(); }
    if (e.key === 'Escape') { if (S.sel) deselect(); else openSheet(false); }
  });
  addEventListener('resize', () => { updateEnquire(); });
  counts(); optCounts(); renderList(); updateEnquire(); liveLine(); setParam('plot', qs.get('plot'));
}

/* ================= 2D plan ================= */
const P2 = { built: false, rot: 0, land: null, vb: null, fit: null, pl: [], tx: [], anim: null };
const SVGNS = 'http://www.w3.org/2000/svg';
const p2r = q => rotV(q, P2.rot);
const p2d = P => 'M' + P.map(q => { const r = p2r(q); return r.x.toFixed(2) + ' ' + r.y.toFixed(2); }).join('L') + 'Z';
const svgEl = (tag, at, parent) => { const e = document.createElementNS(SVGNS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; };
function uprightDeg(v) { let a = Math.atan2(v.y, v.x) * 180 / Math.PI; if (a > 90) a -= 180; if (a < -90) a += 180; return a; }
// north up, unless the screen shows the site at least 30% bigger turned a quarter (north then points left)
function pickRot(land) {
  const base = SITE.rot;
  const { w, h } = planAspect(), aw = Math.max(40, w - 32), ah = Math.max(40, h - 110);
  const scale = r => { const pts = SITE.B.map(q => rotV(q, r)), xs = pts.map(p => p.x), ys = pts.map(p => p.y); return Math.min(aw / (Math.max(...xs) - Math.min(...xs)), ah / (Math.max(...ys) - Math.min(...ys))); };
  const alt = base - Math.PI / 2;
  return scale(alt) > scale(base) * (land ? 1.3 : 1.12) ? alt : base;
}
function planBuild() {
  const host = $('#plan'), box = host.getBoundingClientRect();
  const land = box.width > box.height * 1.05;
  P2.rot = pickRot(land); P2.land = land;
  const { B, blocks, roads } = SITE;
  host.innerHTML = '';
  const svg = svgEl('svg', { class: 'map', role: 'img', 'aria-label': `Site plan of ${SITECFG.name} with every plot and its status` }, host);
  const defs = svgEl('defs', {}, svg);
  const pat = svgEl('pattern', { id: 'hatchSold', patternUnits: 'userSpaceOnUse', width: '2', height: '2', patternTransform: 'rotate(45)' }, defs);
  svgEl('rect', { width: '2', height: '2', fill: '#F0B7AF' }, pat);
  svgEl('rect', { width: '.8', height: '2', fill: '#C8463A' }, pat);
  const g = svgEl('g', {}, svg);
  // site: the internal roads are the site ground between plots; open pieces drawn as plain ground
  for (const o of SITE.outRoads) svgEl('path', { class: 'oroad', d: p2d(o) }, g);
  svgEl('path', { class: 'site', d: p2d(B) }, g);
  for (const b of blocks) svgEl('path', { class: 'blk', d: p2d(b) }, g);
  // plots
  P2.pl = []; P2.tx = [];
  for (const p of plots) {
    const path = svgEl('path', { class: 'pl', d: p2d(p.poly), 'data-no': p.no }, g);
    const c = p2r(p.c);
    // number sized to the plot's narrow side so it reads at the whole-site view
    const P = p.poly, e = i => Math.hypot(P[(i + 1) % P.length].x - P[i].x, P[(i + 1) % P.length].y - P[i].y);
    const wA = P.length === 4 ? (e(0) + e(2)) / 2 : Math.sqrt(Math.abs(area(P))), wB = P.length === 4 ? (e(1) + e(3)) / 2 : wA;
    const narrow = Math.min(wA, wB), chars = Math.max(2, p.no.length);
    const fs = clamp(Math.min(narrow * .62, Math.max(wA, wB) * .88 / (chars * .55)), 1.6, 6.2);
    const t = svgEl('text', { class: 'pn', x: c.x.toFixed(2), y: c.y.toFixed(2), 'font-size': fs.toFixed(2) }, g); t.textContent = p.no;
    P2.pl[p.i] = path; P2.tx[p.i] = t; p.fs = fs;
  }
  P2.fsTyp = plots.map(p => p.fs).sort((a, b) => a - b)[Math.floor(plots.length / 2)] || 3;
  // road names along their centrelines
  P2.roads = roads.map(r => {
    const a = p2r(r.a), b = p2r(r.b), el = svgEl('text', { class: 'rlab' }, g); el.textContent = r.label;
    return { el, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ang: uprightDeg({ x: b.x - a.x, y: b.y - a.y }), len: Math.hypot(b.x - a.x, b.y - a.y), chars: String(r.label).length };
  });
  // fixed map furniture
  host.insertAdjacentHTML('beforeend', `<div class="mapctl">
      <button type="button" id="zIn" aria-label="Zoom in"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button>
      <button type="button" id="zOut" aria-label="Zoom out"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 10h12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button>
      <button type="button" id="fitBtn" aria-label="Show the whole site" title="Whole site"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </div>
    <div class="p2n" role="img" aria-label="North arrow"><svg width="44" height="44" viewBox="0 0 40 40" aria-hidden="true"><g id="p2north" transform="rotate(0 20 20)"><path d="M20 6 L24 20 L16 20 Z" fill="#D9402F"/><path d="M20 34 L24 20 L16 20 Z" fill="#B9B9BF"/></g><text x="20" y="3" text-anchor="middle" dominant-baseline="central" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-weight="700" font-size="0" fill="var(--fg)" id="p2n">N</text></svg></div>
    <div class="sheetbar"><div class="nscale"><svg id="scaleSvg" width="96" height="20" aria-hidden="true"></svg></div><div class="legend"><span><i class="a"></i>Available</span><span><i class="s"></i>Sold</span><span id="lgH"><i class="h"></i>On hold</span></div></div>`);
  const zoomBy = k => { const v = P2.vb, fw = P2.fit.w, nw = clamp(v.w * k, fw / 9, fw * 1.25), nh = nw * v.h / v.w, cx = v.x + v.w / 2, cy = v.y + v.h / 2; planAnimate({ x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh }, 300); };
  $('#zIn').addEventListener('click', () => zoomBy(1 / 1.6)); $('#zOut').addEventListener('click', () => zoomBy(1.6));
  // north in scan coords is "up" after rotateDeg; on screen it turns with the plan
  const nv = p2r(rotV({ x: 0, y: -1 }, -SITE.rot)), nd = Math.atan2(nv.x, -nv.y) * 180 / Math.PI;
  $('#p2north').setAttribute('transform', `rotate(${nd.toFixed(1)} 20 20)`);
  const nr = 15.5, nx = 20 + Math.sin(nd * Math.PI / 180) * nr, ny = 20 - Math.cos(nd * Math.PI / 180) * nr;
  $('#p2n').setAttribute('x', nx.toFixed(1)); $('#p2n').setAttribute('y', ny.toFixed(1));
  $('#fitBtn').addEventListener('click', () => planFit(false));
  // bounds for "whole site"
  const pts = B.concat(...SITE.outRoads).map(p2r), xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  P2.bounds = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  P2.svg = svg; P2.built = true;
  if (!P2.input) { planInput(host); P2.input = true; }
  planPaint();
}
function planAspect() { const r = $('#plan').getBoundingClientRect(); return { w: r.width || 1, h: r.height || 1, r }; }
// room the floating cards take over the plan: title card on top, legend and sheet edge below
function planPads() {
  const r = $('#plan').getBoundingClientRect();
  const top = isDesk() ? 20 : Math.max(20, $('#top').getBoundingClientRect().bottom - r.top + 12), bot = isDesk() ? 70 : 84;
  return { top, bot };
}
function planFitBox() {
  const { w, h } = planAspect(), b = P2.bounds, padX = 16, { top: padTop, bot: padBot } = planPads();
  const kx = (b.x1 - b.x0) / Math.max(40, w - padX * 2), ky = (b.y1 - b.y0) / Math.max(40, h - padTop - padBot), k = Math.max(kx, ky);
  const vw = w * k, vh = h * k, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2 + (padBot - padTop) / 2 * k;
  return { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
}
function planApply() {
  const v = P2.vb; P2.svg.setAttribute('viewBox', `${v.x.toFixed(3)} ${v.y.toFixed(3)} ${v.w.toFixed(3)} ${v.h.toFixed(3)}`);
  // scale bar: a round length 50–110 px long
  const { w } = planAspect(), mpp = v.w / w; let len = 5;
  for (const L of [5, 10, 20, 25, 50, 100, 200]) { if (L / mpp >= 50) { len = L; break; } len = L; }
  planLabels(mpp);
  P2.svg.classList.toggle('far', P2.fsTyp / mpp < 7.5);   // plot numbers only once they can be read
  const px = len / mpp, s = $('#scaleSvg'); if (!s) return;
  s.innerHTML = `<path d="M3 11v5h${px.toFixed(1)}v-5" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M3 11v5h${px.toFixed(1)}v-5" fill="none" stroke="#3A3A3C" stroke-width="1.6"/>
    <text x="${(3 + px + 6).toFixed(1)}" y="13.5" dominant-baseline="central" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-weight="600" font-size="11.5" fill="#3A3A3C" stroke="#fff" stroke-width="3" paint-order="stroke">${len} m</text>`; s.setAttribute('width', (Math.ceil(px) + 56).toString());
}
function planLabels(mpp) {
  if (!P2.roads) return;
  const fs = clamp(11.5 * mpp, 2.2, 5.2);   // ~11.5 px on screen, never wider than a 30 ft road
  for (const r of P2.roads) {
    const { el, m } = r;
    el.setAttribute('x', m.x.toFixed(2)); el.setAttribute('y', m.y.toFixed(2)); el.setAttribute('font-size', fs.toFixed(2));
    el.setAttribute('transform', `rotate(${r.ang.toFixed(2)} ${m.x.toFixed(2)} ${m.y.toFixed(2)})`);
    el.style.display = r.chars * fs * .62 > r.len * .9 ? 'none' : '';
  }
}
function planAnimate(to, dur = 520) {
  if (reduced || !P2.vb) { P2.vb = to; planApply(); return; }
  const from = { ...P2.vb }, t0 = performance.now();
  cancelAnimationFrame(P2.anim);
  const step = now => { const k = ease(clamp((now - t0) / dur, 0, 1)); P2.vb = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, w: from.w + (to.w - from.w) * k, h: from.h + (to.h - from.h) * k }; planApply(); if (k < 1) P2.anim = requestAnimationFrame(step); };
  P2.anim = requestAnimationFrame(step);
}
function planFit(instant) { P2.fit = planFitBox(); if (instant || !P2.vb) { P2.vb = { ...P2.fit }; planApply(); } else planAnimate(P2.fit); }
// bring a plot into the part of the plan the plot card does not cover
function planFocus(p, zoom) {
  if (!P2.built || !p) return;
  const { w, h, r } = planAspect(), v = P2.vb, c = p2r(p.c);
  const pan = $('#panel').getBoundingClientRect(), pp = planPads(), visBot = isDesk() ? r.bottom - pp.bot : Math.min(r.bottom - pp.bot, pan.top - 12), visTop = r.top + pp.top;
  const vh = Math.max(80, visBot - visTop), cyPx = visTop - r.top + vh / 2;
  let nw = v.w; if (zoom) nw = Math.min(v.w, P2.fit.w / 2.4);
  const nh = nw * h / w;
  const sx = r.left + (c.x - v.x) / v.w * w, sy = r.top + (c.y - v.y) / v.h * h;
  if (!zoom && sx > r.left + 30 && sx < r.right - 30 && sy > visTop + 10 && sy < visBot - 10) return;   // already in view
  planAnimate({ x: c.x - nw / 2, y: c.y - cyPx / h * nh, w: nw, h: nh }, 650);
}
function planPaint() {
  if (!P2.built) return;
  for (const p of plots) {
    const cls = `${p.status}${p.dim ? ' dim' : ''}${p.no === S.sel ? ' on' : ''}`;
    P2.pl[p.i].setAttribute('class', 'pl ' + cls); P2.tx[p.i].setAttribute('class', 'pn ' + cls);
  }
  const lh = $('#lgH'); if (lh) lh.hidden = !plots.some(p => p.status === 'hold');
}
function planInput(host) {
  const ptrs = new Map(); let downNo = null, moved = 0, last = null;
  const world = (cx, cy) => { const { w, h, r } = planAspect(), v = P2.vb; return { x: v.x + (cx - r.left) / w * v.w, y: v.y + (cy - r.top) / h * v.h }; };
  const zoomAt = (cx, cy, k) => {
    const { w, h, r } = planAspect(), v = P2.vb, fw = P2.fit.w;
    const nw = clamp(v.w * k, fw / 9, fw * 1.25), nh = nw * h / w, wp = world(cx, cy);
    P2.vb = { x: wp.x - (cx - r.left) / w * nw, y: wp.y - (cy - r.top) / h * nh, w: nw, h: nh }; planApply();
  };
  host.addEventListener('pointerdown', e => {
    if (e.target.closest('button,.sheetbar,.mapctl,.p2n')) return;
    cancelAnimationFrame(P2.anim);
    try { host.setPointerCapture(e.pointerId); } catch (err) { } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) { const t = e.target.closest('[data-no]'); downNo = t ? t.dataset.no : null; moved = 0; }
    else downNo = null;
    last = null;
  });
  host.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y; moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { host.classList.add('drag'); const { w, h } = planAspect(); P2.vb.x -= dx / w * P2.vb.w; P2.vb.y -= dy / h * P2.vb.h; planApply(); }
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (last) { const { w, h } = planAspect(); P2.vb.x -= (m.x - last.m.x) / w * P2.vb.w; P2.vb.y -= (m.y - last.m.y) / h * P2.vb.h; zoomAt(m.x, m.y, last.d / Math.max(1, d)); }
      last = { d, m }; moved = 99;
    }
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); last = null; host.classList.remove('drag');
    if (!ptrs.size && moved <= 6 && downNo) { const no = downNo; downNo = null; if (S.sel === no) deselect(); else select(no, { fly: false }); }
  };
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  host.addEventListener('wheel', e => { e.preventDefault(); cancelAnimationFrame(P2.anim); zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0016))); }, { passive: false });
  host.addEventListener('pointerover', e => { const t = e.target.closest('[data-no]'); if (!t || ptrs.size || coarse) return; const p = byNo[t.dataset.no], tp = $('#tip'); tp.textContent = `Plot ${p.no} · ${cents(p.cents)} cents · ${STATUS_LABEL[p.status]}`; tp.style.opacity = 1; });
  host.addEventListener('pointermove', e => { if (coarse) return; const tp = $('#tip'); if (!e.target.closest('[data-no]')) { tp.style.opacity = 0; return; } const r = $('#stage').getBoundingClientRect(); tp.style.left = (e.clientX - r.left + 14) + 'px'; tp.style.top = (e.clientY - r.top + 14) + 'px'; });
  host.addEventListener('pointerleave', () => { $('#tip').style.opacity = 0; });
  new ResizeObserver(() => {
    if (!P2.built) return;
    const { w, h } = planAspect(), land = w > h * 1.05;
    if (land !== P2.land) { P2.built = false; planBuild(); planFit(true); if (S.sel) planFocus(byNo[S.sel], false); return; }
    const oldFit = P2.fit, v = P2.vb; P2.fit = planFitBox();
    if (!v || !oldFit) { planFit(true); return; }
    const k = v.w / oldFit.w, cx = v.x + v.w / 2, cy = v.y + v.h / 2, nw = P2.fit.w * k, nh = nw * h / w;
    P2.vb = { x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh }; planApply();
  }).observe(host);
}
function showPlan() {
  $('#plan').hidden = false;
  if (!P2.built) planBuild();
  planFit(true); planPaint();
  if (S.sel) requestAnimationFrame(() => planFocus(byNo[S.sel], true));
}

// debug/QA hook (read-only)
window.__prid = { get state() { return { site: SITECFG?.id, sel: S.sel, liveOk: S.liveOk, plots: plots.length }; }, select: no => select(no, { fly: true }), plot: no => { const p = byNo[no]; return p && { no: p.no, cents: p.cents, status: p.status, facing: p.facing, corner: p.corner, bearing: p.bearing }; }, all: () => plots.map(p => [p.no, p.facing, p.corner ? 'C' : '']) };

boot().catch(err => { console.error(err); loadFailed(); });
