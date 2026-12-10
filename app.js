// PRID layouts · 2D live plot map. One app, many sites: per-site settings in data/site.json,
// geometry in data/layout.json (scan pixels, y down), statuses in data/plots-live.json.
// Derived from the Mythri Enclave app's 2D plan + UI (no three.js).

/* ================= constants ================= */
// Admin build: /<venture>/admin/ loads this same file with window.PRID_ADMIN = true (paths then climb one folder).
// The customer page never loads staff-common.js, so it carries no staff code at all.
const ADMIN = !!window.PRID_ADMIN, B = ADMIN ? '../' : '';
const DATA = { site: B + 'data/site.json', layout: B + 'data/layout.json', live: B + 'data/plots-live.json' };
// statuses: from the venture's API (site.json "api") every 10 s; without it, or while it is down, data/plots-live.json
const LIVE_EVERY = 60000, API_EVERY = 10000;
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

/* ================= language (customer page only; admin stays English) =================
   One choice for every PRID page: localStorage "prid.lang" (?lang=te|en overrides it, set in index.html <head>). */
const DICT = {
  en: {
    stage: 'Site plan', panel: 'Plots and amenities', grab: 'Show or hide the plot finder', lang: 'Language',
    'c.available': 'Available', 'c.sold': 'Sold', 'c.hold': 'On hold',
    'tab.plots': 'Plots', 'tab.site': 'Amenities', 'tab.near': 'Nearby', find: 'Find a plot', search: 'Search plot number', filters: 'Filters',
    'f.size': 'Size', 'f.facing': 'Facing', 'band.s': 'Under 5 cents', 'band.m': '5 to 7 cents', 'band.l': '7 cents and above',
    'f.avail': 'Show available only', 'f.clear': 'Clear all',
    'face.North': 'North', 'face.South': 'South', 'face.East': 'East', 'face.West': 'West', 'face.Corner': 'Corner',
    infra: 'Infrastructure', dir: 'Directions to the site', 'dir.sub': 'Opens Google Maps', talk: 'Talk to us',
    'foot.note': 'Plot status shown is indicative. Please confirm with our team. Price on request.', hub: 'All PRID ventures ›',
    retry: 'Try again', 'wa.btn': 'Enquire on WhatsApp', 'wa.plotBtn': ({ no }) => `Enquire about Plot ${no}`,
    'wa.plot': ({ no, name }) => `Hi, I'm interested in Plot ${no} at ${name}. Please share the price and details.`,
    'wa.gen': ({ name }) => `Hi, I'm interested in plots at ${name}. Please share availability and price.`,
    'ld.fail': "We couldn't load the plan. Check your connection and try again.", 'ld.read': 'Reading the layout', 'ld.draw': 'Drawing the plots',
    'ld.type': 'Setting the type', 'ld.status': 'Checking plot status', 'ld.ready': 'Ready',
    noPlot: ({ no }) => `There's no Plot ${no} on this plan. Check the number and try again.`,
    title: ({ name }) => `${name} · Plot map · Prudhvi Raj Infra Developers`,
    'tz.site.aria': 'See all amenities', 'tz.site': ({ n }) => n > 1 ? `${n} features ›` : '30 ft roads ›', 'tz.near.aria': 'See nearby landmarks', 'tz.near': 'Landmarks ›',
    updated: ({ t }) => `Updated ${t}`, lastSaved: 'Last saved plan',
    feedmsg: ({ wa }) => `Showing the last saved plan. Ask us on <a href="${wa}" target="_blank" rel="noopener">WhatsApp</a> for the latest status.`,
    noMatch: ({ wa }) => `No plots match right now. Try another size or facing, or ask us on <a href="${wa}" target="_blank" rel="noopener">WhatsApp</a>.`,
    match: ({ n, na }) => `${n} plot${n === 1 ? '' : 's'} match · ${na} available now`,
    'facing.check': 'Facing shared on enquiry', 'facing.check.short': 'facing on enquiry',
    twoRoads: ({ w }) => `Two roads · ${w}`, cornerF: ({ w }) => `Corner · ${w} facing`, faced: ({ w }) => `${w} facing`, and: ' & ',
    'st.available': 'Available', 'st.hold': 'On hold', 'st.sold': 'Sold',
    'st.line.hold': 'Held for a buyer. Ask to be told if it opens up.',
    plot: ({ no }) => `Plot ${no}`, cents: ({ c }) => `${c} cents`, sqyd: ({ n }) => `${n} sq yd`, sqft: ({ n }) => `${n} sq ft`,
    listAria: ({ no, c, st }) => `Plot ${no}, ${c} cents, ${st}`,
    close: 'Close plot card', simBtn: 'Show similar plots', simLead: 'Available plots of a similar size, nearest first:',
    call: 'Call', share: 'Share', area: 'Area', facing: 'Facing', price: 'Price', onReq: 'On request',
    fnote: 'Facing is from the layout plan. Please confirm with our team.',
    copied: ({ no }) => `Link copied. It opens on Plot ${no}.`, shareTitle: ({ no, name }) => `Plot ${no} · ${name}`, shareText: ({ no, name }) => `Plot ${no} at ${name}`,
    landmarks: 'Landmarks', planAria: () => `Site plan of ${SITECFG ? SITECFG.name : ''} with every plot and its status`,
    zin: 'Zoom in', zout: 'Zoom out', fit: 'Show the whole site', fitT: 'Whole site', northArrow: 'North arrow',
  },
  te: {
    stage: 'సైట్ ప్లాన్', panel: 'ప్లాట్లు, అమెనిటీస్', grab: 'ప్లాట్ లిస్ట్ చూపించు లేదా దాచు', lang: 'భాష',
    'c.available': 'అందుబాటులో', 'c.sold': 'అమ్ముడైనవి', 'c.hold': 'హోల్డ్‌లో',
    'tab.plots': 'ప్లాట్లు', 'tab.site': 'అమెనిటీస్', 'tab.near': 'దగ్గర్లో', find: 'ప్లాట్ వెతకండి', search: 'ప్లాట్ నంబర్ వెతకండి', filters: 'ఫిల్టర్',
    'f.size': 'సైజు', 'f.facing': 'ఫేసింగ్', 'band.s': '5 సెంట్ల లోపు', 'band.m': '5 నుండి 7 సెంట్లు', 'band.l': '7 సెంట్లు, ఆ పైన',
    'f.avail': 'అందుబాటులో ఉన్నవే', 'f.clear': 'క్లియర్',
    'face.North': 'ఉత్తరం', 'face.South': 'దక్షిణం', 'face.East': 'తూర్పు', 'face.West': 'పడమర', 'face.Corner': 'కార్నర్',
    'face.North-East': 'ఈశాన్యం', 'face.South-East': 'ఆగ్నేయం', 'face.South-West': 'నైరుతి', 'face.North-West': 'వాయువ్యం',
    infra: 'ఇన్‌ఫ్రాస్ట్రక్చర్', dir: 'సైట్‌కి దారి', 'dir.sub': 'గూగుల్ మ్యాప్స్‌లో ఓపెన్ అవుతుంది', talk: 'మాతో మాట్లాడండి',
    'foot.note': 'ఇక్కడ చూపిన ప్లాట్ స్టేటస్ సుమారుగా మాత్రమే. మా టీమ్‌తో ఒకసారి కన్ఫర్మ్ చేసుకోండి. ధర అడిగితే చెప్తాం.', hub: 'అన్ని PRID వెంచర్లు ›',
    retry: 'మళ్ళీ ప్రయత్నించండి', 'wa.btn': 'వాట్సాప్‌లో అడగండి', 'wa.plotBtn': ({ no }) => `ప్లాట్ ${no} గురించి అడగండి`,
    'wa.plot': ({ no, name }) => `నమస్తే, ${name} లో ప్లాట్ ${no} గురించి తెలుసుకోవాలి. రేటు, వివరాలు పంపండి.`,
    'wa.gen': ({ name }) => `నమస్తే, ${name} లో ప్లాట్ల గురించి తెలుసుకోవాలి. ఏ ప్లాట్లు ఉన్నాయి, రేటు ఎంత, చెప్పండి.`,
    'ld.fail': 'ప్లాన్ లోడ్ కాలేదు. ఇంటర్నెట్ చూసుకుని మళ్ళీ ప్రయత్నించండి.', 'ld.read': 'లేఅవుట్ చదువుతున్నాం', 'ld.draw': 'ప్లాట్లు గీస్తున్నాం',
    'ld.type': 'అక్షరాలు సెట్ చేస్తున్నాం', 'ld.status': 'ప్లాట్ స్టేటస్ చూస్తున్నాం', 'ld.ready': 'రెడీ',
    noPlot: ({ no }) => `ఈ ప్లాన్‌లో ప్లాట్ ${no} లేదు. నంబర్ చూసి మళ్ళీ టైప్ చేయండి.`,
    title: ({ name, te }) => `${name}${te ? ' · ' + te : ''} · ప్లాట్ మ్యాప్`,
    'tz.site.aria': 'అన్ని అమెనిటీస్ చూడండి', 'tz.site': ({ n }) => n > 1 ? `${n} సౌకర్యాలు ›` : '30 అడుగుల రోడ్లు ›', 'tz.near.aria': 'దగ్గర్లో ఉన్న ముఖ్యమైన ప్రదేశాలు చూడండి', 'tz.near': 'ముఖ్యమైన ప్రదేశాలు ›',
    updated: ({ t }) => `${t} కి అప్‌డేట్`, lastSaved: 'చివరిగా సేవ్ చేసిన ప్లాన్',
    feedmsg: ({ wa }) => `చివరిగా సేవ్ చేసిన ప్లాన్ చూపిస్తున్నాం. లేటెస్ట్ స్టేటస్ కోసం <a href="${wa}" target="_blank" rel="noopener">వాట్సాప్‌లో</a> అడగండి.`,
    noMatch: ({ wa }) => `ఇప్పుడు ఏ ప్లాట్ సరిపోలేదు. వేరే సైజు లేదా ఫేసింగ్ చూడండి, లేదా <a href="${wa}" target="_blank" rel="noopener">వాట్సాప్‌లో</a> అడగండి.`,
    match: ({ n, na }) => `${n} ${n === 1 ? 'ప్లాట్ సరిపోయింది' : 'ప్లాట్లు సరిపోయాయి'} · ${na} ఇప్పుడు అందుబాటులో`,
    'facing.check': 'ఫేసింగ్ అడిగితే చెప్తాం', 'facing.check.short': 'ఫేసింగ్ అడిగితే చెప్తాం',
    twoRoads: ({ w }) => `రెండు రోడ్లు · ${w}`, cornerF: ({ w }) => `కార్నర్ · ${w} ఫేసింగ్`, faced: ({ w }) => `${w} ఫేసింగ్`, and: ', ',
    'st.available': 'అందుబాటులో ఉంది', 'st.hold': 'హోల్డ్‌లో ఉంది', 'st.sold': 'అమ్ముడైంది',
    'st.line.hold': 'ఒకరి కోసం హోల్డ్‌లో ఉంది. మళ్ళీ ఖాళీ అయితే చెప్పమని అడగండి.',
    plot: ({ no }) => `ప్లాట్ ${no}`, cents: ({ c }) => `${c} సెంట్లు`, sqyd: ({ n }) => `${n} గజాలు`, sqft: ({ n }) => `${n} స్క్వేర్ ఫీట్`,
    listAria: ({ no, c, st }) => `ప్లాట్ ${no}, ${c} సెంట్లు, ${st}`,
    close: 'ప్లాట్ కార్డ్ మూసేయండి', simBtn: 'ఇలాంటి ప్లాట్లు చూడండి', simLead: 'ఇదే సైజులో అందుబాటులో ఉన్న ప్లాట్లు, దగ్గరివి ముందు:',
    call: 'కాల్', share: 'షేర్', area: 'సైజు', facing: 'ఫేసింగ్', price: 'ధర', onReq: 'అడిగితే చెప్తాం',
    fnote: 'ఫేసింగ్ లేఅవుట్ ప్లాన్ ప్రకారం ఇచ్చాం. మా టీమ్‌తో ఒకసారి కన్ఫర్మ్ చేసుకోండి.',
    copied: ({ no }) => `లింక్ కాపీ అయింది. ఇది ప్లాట్ ${no} దగ్గర ఓపెన్ అవుతుంది.`, shareTitle: ({ no, name }) => `ప్లాట్ ${no} · ${name}`, shareText: ({ no, name }) => `${name} లో ప్లాట్ ${no}`,
    landmarks: 'ముఖ్యమైన ప్రదేశాలు', planAria: () => `${SITECFG ? SITECFG.name : ''} సైట్ ప్లాన్, ప్రతి ప్లాట్ స్టేటస్‌తో`,
    zin: 'జూమ్ ఇన్', zout: 'జూమ్ అవుట్', fit: 'మొత్తం సైట్ చూపించు', fitT: 'మొత్తం సైట్', northArrow: 'ఉత్తరం దిక్కు',
  },
};
// venture names stay in English, with a Telugu line; site.json text (amenities, names, roads) is translated by its English wording
const TE_NAME = { ekam: 'ఏకం రెసిడెన్సెస్', pranava: 'ప్రణవ ఎన్‌క్లేవ్', mythri: 'మైత్రి ఎన్‌క్లేవ్' };
const TE_TEXT = {
  'Vinod Reddy': 'వినోద్ రెడ్డి', 'Vishal Reddy': 'విశాల్ రెడ్డి',
  'CC roads': 'సీసీ రోడ్లు', '30 ft wide roads inside the layout': 'లేఅవుట్ లోపల 30 అడుగుల రోడ్లు', 'Underground drainage': 'అండర్‌గ్రౌండ్ డ్రైనేజ్',
  'Electricity': 'కరెంట్', 'Water supply': 'వాటర్ సప్లై', 'Grand entrance arch': 'గ్రాండ్ ఎంట్రన్స్ ఆర్చ్', 'At the gate': 'గేట్ దగ్గర',
  'Compound wall': 'కాంపౌండ్ వాల్', 'Around the layout': 'లేఅవుట్ చుట్టూ', 'Solar fencing': 'సోలార్ ఫెన్సింగ్',
  'Avenue plantation': 'అవెన్యూ ప్లాంటేషన్', 'Trees along the roads': 'రోడ్ల పక్కన చెట్లు',
};
let LANG = !ADMIN && document.documentElement.lang === 'te' ? 'te' : 'en';
function tl(k, vars) { const v = DICT[LANG][k] ?? DICT.en[k]; return typeof v === 'function' ? v(vars || {}) : (v ?? k); }
const tx = s => (LANG === 'te' && TE_TEXT[s]) || s;
const ROAD_TE = { Road: 'రోడ్', East: 'తూర్పు', West: 'పడమర', North: 'ఉత్తరం', South: 'దక్షిణం' };
const roadTx = s => LANG === 'te' ? String(s).replace(/\b(Road|East|West|North|South)\b/g, w => ROAD_TE[w]) : s;
const stLabel = st => tl('st.' + st), cnt = c => tl('cents', { c: cents(c) });
function setTx(el, str) {   // replace an element's own words, keep its icons / counters
  if (!el.children.length) { el.textContent = str; return; }
  const n = [...el.childNodes].find(x => x.nodeType === 3 && x.textContent.trim()); if (!n) return;
  n.textContent = n.textContent.match(/^\s*/)[0] + str + n.textContent.match(/\s*$/)[0];
}
function applyStatic() {
  if (ADMIN) return;
  document.documentElement.lang = LANG;
  $$('[data-i18n]').forEach(el => setTx(el, tl(el.dataset.i18n)));
  $$('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', tl(el.dataset.i18nAria)));
  $$('[data-i18n-ph]').forEach(el => el.setAttribute('placeholder', tl(el.dataset.i18nPh)));
  $$('[data-i18n-title]').forEach(el => el.setAttribute('title', tl(el.dataset.i18nTitle)));
  $$('#lang [data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === LANG)));
}
function setLang(l) {
  if (ADMIN || !DICT[l] || l === LANG) return;
  LANG = l; try { localStorage.setItem('prid.lang', l); } catch (e) { }
  setParam('lang', null);
  const pn = $('#panel'), st = pn ? pn.scrollTop : 0;
  applyStatic();
  if (!SITECFG) return;                 // still loading: the rest renders in the chosen language
  applySite();
  if (!plots.length) return;
  counts(); applyFilters(); renderCard(); updateEnquire(); liveLine(); renderInfo();
  if (P2.built) { for (const r of P2.roads || []) { r.el.textContent = roadTx(r.label); r.chars = String(r.el.textContent).length; } planApply(); }
  if (pn && !S.sel) pn.scrollTop = st;
  document.fonts.ready.then(() => { resize(); if (P2.built) planApply(); });
}

/* ================= site config ================= */
let SITECFG = null;
const waLink = t => `https://wa.me/${SITECFG.wa}?text=${encodeURIComponent(t)}`;
const MSG = {
  plot: no => tl('wa.plot', { no, name: SITECFG.name }),
  gen: () => tl('wa.gen', { name: SITECFG.name }),
};
const telOf = n => '+91' + String(n).replace(/\D/g, '').slice(-10);
const lead = () => (SITECFG.contacts && SITECFG.contacts[0]) || ['', ''];

/* ================= loader ================= */
function progress(p, step) { $('#bar').style.width = Math.round(p * 100) + '%'; if (step) $('#ldStep').textContent = step; }
function loadFailed() {
  progress(0, tl('ld.fail'));
  const b = $('#ldRetry'); b.textContent = tl('retry'); b.hidden = false; b.onclick = () => location.reload();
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
const S = { status: {}, sel: null, filt: { band: new Set(), face: new Set(), avail: false, q: '' }, liveAt: null, liveOk: false, apiOk: false, meta: {} };
// staff mode (only when site.json carries "api"): who = {name, code} in localStorage "prid.staff.<site id>"
const P = ADMIN ? (window.PRID || null) : null;
const STF = { on: false, quick: null, buy: {}, pending: new Set() };
const who = () => (STF.on && P.staff()) || null;
let SITE, plots = [], byNo = {};

/* ================= boot ================= */
async function boot() {
  progress(.12, tl('ld.read'));
  const fontP = Promise.race([Promise.all([document.fonts.load('600 100px "Anek Latin"'), document.fonts.load('500 14px "Anek Latin"')]), new Promise(r => setTimeout(r, 2500))]);
  const siteP = getJSON(DATA.site, 10000, 'no-cache');
  const liveP = siteP.then(c => { S.api = String(c.api || '').replace(/\/+$/, ''); STF.on = !!(P && P.init(c)); return loadLive(); }).catch(() => { });
  let cfg, L;
  try { [cfg, L] = await Promise.all([siteP, getJSON(DATA.layout, 15000, 'no-cache')]); }
  catch (e) { console.error(e); loadFailed(); return; }
  SITECFG = cfg; S.api = String(cfg.api || '').replace(/\/+$/, ''); STF.on = !!(P && P.init(cfg)); applySite();
  progress(.45, tl('ld.draw'));
  buildData(L);
  await fontP; progress(.65, tl('ld.type'));
  await Promise.race([liveP, new Promise(r => setTimeout(r, 2200))]);
  // a slow connection must not show every plot as available: until the live feed answers, paint the last saved statuses
  if (!S.liveAt) { try { const d = await getJSON(DATA.live, 4000); if (!S.liveAt) applyLive(d.plots || [], false); } catch (e) { } }
  progress(.85, tl('ld.status'));
  initUI();
  showPlan();
  progress(1, tl('ld.ready'));
  const ld = $('#loader');
  setTimeout(() => ld.classList.add('out'), 160);
  setTimeout(() => { ld.style.display = 'none'; }, 800);
  const deep = qs.get('plot');
  if (deep) { const no = deep.toUpperCase(); if (byNo[no]) setTimeout(() => select(no, { fly: true }), 450); else msg(tl('noPlot', { no: deep })); }
  setInterval(() => { if (document.visibilityState === 'visible') loadLive(); }, S.api ? API_EVERY : LIVE_EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadLive(); });
  staffBoot();
}
const hubUrl = () => !SITECFG.hub ? '' : ADMIN ? SITECFG.hub.replace(/\/?$/, '/') + 'admin/' : SITECFG.hub;
function applySite() {
  const c = SITECFG;
  document.title = tl('title', { name: c.name, te: TE_NAME[c.id] });
  const te = $('#siteTe'); if (te) te.textContent = TE_NAME[c.id] || '';
  const md = document.querySelector('meta[name="description"]'); if (md) md.content = `Every plot at ${c.name} with its live status, size and facing. Prudhvi Raj Infra Developers.`;
  $('#siteName').textContent = c.name; $('#ldName').textContent = c.name;
  const hub = $('#hubLink'); if (c.hub) { hub.href = hubUrl(); hub.hidden = false; }
  $('#contacts').innerHTML = (c.contacts || []).map(([n, ph]) => `<li><span>${esc(tx(n))}</span><a href="tel:${telOf(ph)}">${esc(ph)}</a></li>`).join('');
  const [ln, lp] = lead(); $('#enqWho').textContent = [tx(ln), lp].filter(Boolean).join(' · ');
  // tabs + teasers: Amenities always; Nearby only when the site config carries it
  const near = !!c.nearby, am = c.amenities || [];
  $('#tb-near').hidden = !near;
  $('#tb-site').hidden = !am.length;
  const T = [];
  if (am.length) T.push(`<button type="button" class="teaser" data-go="site" aria-label="${tl('tz.site.aria')}"><img src="${B}assets/am-${esc(am[0][0])}.webp" alt="" width="60" height="42"><span class="tz-t"><b>${tl('tab.site')}</b><em>${esc((LANG === 'en' && c.teaser) || tl('tz.site', { n: am.length }))}</em></span></button>`);
  if (near) { const t = c.nearby.teaser || {}; T.push(`<button type="button" class="teaser" data-go="near" aria-label="${tl('tz.near.aria')}">${t.img ? `<img src="${B}assets/${esc(t.img)}" alt="" width="60" height="42">` : ''}<span class="tz-t"><b>${tl('tab.near')}</b><em>${esc((LANG === 'en' && t.line) || tl('tz.near'))}</em></span></button>`); }
  $('#teasers').innerHTML = T.join(''); $('#teasers').classList.toggle('one', T.length === 1);
}

/* ================= live statuses ================= */
const norm = s => { s = String(s || '').toLowerCase().trim(); return s === 'sold' ? 'sold' : (s === 'hold' || s === 'on hold' || s === 'onhold' || s.startsWith('block')) ? 'hold' : 'available'; };
async function getJSON(url, ms, cache = 'no-store') {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { cache, signal: ac.signal }); if (!r.ok) throw new Error(url + ' ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
async function loadLive() {
  if (S.api) {
    try { const j = P && STF.on ? await P.plots(8000) : await getJSON(S.api + '/plots', 8000); applyLive(j.plots || [], true); S.apiOk = true; return; }
    catch (e) { if (S.apiOk) { S.liveOk = false; liveLine(); return; } }   // keep the last live statuses, flag them as not live
  }
  let data = null;
  try { data = await getJSON(DATA.live, 8000); } catch (e) { data = null; }
  if (!data) { S.liveOk = false; if (S.liveAt) liveLine(); return; }
  applyLive(data.plots || [], !S.api);
}
// rows → statuses; a plot a staff change is still saving keeps its new status
function applyLive(rows, live) {
  const next = {};
  for (const p of rows) { const no = String(p.no).toUpperCase(); next[no] = norm(p.status); if (live && STF.on) S.meta[no] = { at: p.at || '', by: p.by || '' }; }
  for (const no of STF.pending) next[no] = (S.statusRaw || {})[no] || 'available';
  for (const no of Object.keys(next)) if (next[no] === 'available') delete next[no];
  S.liveOk = live; S.liveAt = new Date();
  const changed = JSON.stringify(next) !== JSON.stringify(S.statusRaw || {});
  S.statusRaw = next;
  if (plots.length && changed) { for (const p of plots) p.status = next[p.no] || 'available'; onStatusChange(); }
  liveLine();
}
function liveLine() {
  const el = $('#live'); if (!el || !S.liveAt || !SITECFG) return;
  const t = S.liveAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  el.textContent = S.liveOk ? tl('updated', { t }) : tl('lastSaved');
  el.classList.toggle('stale', !S.liveOk);
  let fm = $('#feedmsg');
  if (!S.liveOk) { if (!fm) { fm = document.createElement('p'); fm.id = 'feedmsg'; fm.className = 'qmsg'; fm.style.cssText = 'padding:0 16px 6px;color:var(--muted)'; $('.counts').after(fm); } fm.innerHTML = tl('feedmsg', { wa: waLink(MSG.gen()) }); }
  else if (fm) fm.remove();
}
function onStatusChange() { applyFilters(); counts(); if (S.sel) renderCard(); updateEnquire(); }

/* ================= data → plan (metres, y down) ================= */
function buildData(L) {
  const k = +L.mPerPx || 0.1, rot = (+L.rotateDeg || 0) * Math.PI / 180;
  const W = q => ({ x: q[0] * k, y: q[1] * k });
  const B = clean(L.boundary.map(W));
  const blocks = (L.blocks || []).map(b => clean(b.map(W))).filter(b => b.length >= 3);
  // layout.json may carry "facing" (e.g. "South & East", "North-East & East") and "corner" per plot; they win over the computed facing
  const raw = L.plots.map(p => ({ no: String(p.no).toUpperCase().trim(), cents: +p.cents || 0, poly: clean(p.pts.map(W)), fx: typeof p.facing === 'string' && p.facing.trim() ? p.facing.trim() : null, cx: typeof p.corner === 'boolean' ? p.corner : null })).filter(p => p.poly.length >= 3);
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
    const fxDirs = p.fx ? p.fx.split('&').map(t => t.trim()).filter(Boolean) : null;
    const rec = {
      i: plots.length, no: p.no, cents: p.cents, poly, c: centroid(poly), bearing: fronts.length ? toDir(fronts[0].n).brg : null,
      fx: !!fxDirs, facing: fxDirs ? fxDirs.join(' & ') : dirs.length ? dirs.slice(0, 2).join(' & ') : 'check', dirs: fxDirs || dirs,
      corner: p.cx != null ? p.cx : fxDirs ? (fxDirs.length >= 2 && !(fxDirs.length === 2 && OPPOSITE[fxDirs[0]] === fxDirs[1])) : corner, band: band(p.cents),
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
  if (who()) refreshBuyer(no);
}
// staff "When I tap a plot: mark …" mode: a tap sets the status instead of opening the card
function quickTap(no) { if (!STF.quick || !who()) return false; if (S.sel) deselect(); setStatus(no, STF.quick); return true; }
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
  else if (!n) ml.innerHTML = tl('noMatch', { wa: waLink(MSG.gen()) });
  else ml.textContent = tl('match', { n, na });
  const fc = S.filt.band.size + S.filt.face.size + (S.filt.avail ? 1 : 0); $('#filtBtn').innerHTML = fc ? `${tl('filters')} <em>${fc}</em>` : tl('filters');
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
const OPPOSITE = { North: 'South', South: 'North', East: 'West', West: 'East', 'North-East': 'South-West', 'South-West': 'North-East', 'North-West': 'South-East', 'South-East': 'North-West' };
function facingText(p) {
  if (p.facing === 'check') return tl('facing.check');
  const parts = p.fx ? p.dirs : p.dirs.slice(0, 2), fw = d => (LANG === 'te' && DICT.te['face.' + d]) || d, w = parts.map(fw).join(tl('and'));
  if (parts.length === 2 && OPPOSITE[parts[0]] === parts[1]) return tl('twoRoads', { w });
  if (p.corner) return tl('cornerF', { w });
  return tl('faced', { w: fw(parts[0]) });
}
function renderList() {
  const act = filtActive();
  const RK = { available: 0, hold: 1, sold: 2 };
  const list = [...plots].sort((a, b) => act ? ((a.dim - b.dim) || natKey(a.no) - natKey(b.no)) : (RK[a.status] - RK[b.status]) || natKey(a.no) - natKey(b.no));
  const nOf = st => plots.filter(q => q.status === st).length; let lastSt = null; $('#list').classList.toggle('grouped', !act);
  $('#list').innerHTML = list.map(p => `${!act && p.status !== lastSt ? `<li class="sec">${stLabel((lastSt = p.status))}<span>${nOf(p.status)}</span></li>` : ''}<li class="${p.dim ? 'dim' : ''}${p.no === S.sel ? ' on' : ''}"><button type="button" data-no="${esc(p.no)}" aria-label="${esc(tl('listAria', { no: p.no, c: cents(p.cents), st: stLabel(p.status) }))}"><span class="no ${p.status}">${esc(p.no)}</span><span class="tx"><b>${esc(tl('plot', { no: p.no }))}</b><span class="meta">${cnt(p.cents)}${FACING_ON ? ' · ' + (p.facing === 'check' ? tl('facing.check.short') : facingText(p)) : ''}</span></span><span class="st ${p.status}">${stLabel(p.status)}</span></button></li>`).join('');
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
  const p = byNo[S.sel], sold = p.status === 'sold', sims = sold ? similar(p) : [], [ln, lp] = lead(), staff = !!who();
  const I_X = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const I_CALL = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6.6 3.5h2.6l1.4 4.1-2 1.4a11 11 0 0 0 6.4 6.4l1.4-2 4.1 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const I_SHARE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3.5v11M8 7.5l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 11H6.5a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 17.5 11h-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  c.innerHTML = `
    <div class="hd"><div><h2 class="num">${esc(tl('plot', { no: p.no }))}</h2>
      <p class="sub"><span class="pill ${p.status}"><i class="sw ${p.status}"></i>${stLabel(p.status)}</span><span>${cnt(p.cents)}</span></p></div>
      <button type="button" class="close" data-close aria-label="${tl('close')}">${I_X}</button></div>
    ${staff ? staffBlock(p) : `${p.status === 'hold' ? `<p class="pline">${tl('st.line.hold')}</p>` : ''}
    <div class="actions">${sold ? `<button type="button" class="solid" data-sim aria-expanded="${simOpen}">${tl('simBtn')}</button>` : `<a class="solid" target="_blank" rel="noopener" href="${waLink(MSG.plot(p.no))}">${tl('wa.btn')}${ln ? `<small>${esc(tx(ln))}</small>` : ''}</a>`}
      ${lp ? `<a class="sq" href="tel:${telOf(lp)}">${I_CALL}${tl('call')}</a>` : ''}<button type="button" class="sq" data-share>${I_SHARE}${tl('share')}</button></div>
    ${sold && simOpen ? `<div class="sims" id="sims">${sims.length ? `<p>${tl('simLead')}</p><div class="row">${sims.map(q => `<button type="button" data-go="${esc(q.no)}">${esc(q.no)}<small>${cnt(q.cents)}</small></button>`).join('')}</div>` : `<p>${tl('noMatch', { wa: waLink(MSG.gen()) })}</p>`}</div>` : ''}`}
    <div class="group">
      <div class="row"><div><p class="k">${tl('area')}</p><p class="v">${cnt(p.cents)}</p></div><p class="n">${tl('sqyd', { n: sqyd(p.cents) })}<br>${tl('sqft', { n: sqft(p.cents) })}</p></div>
      ${FACING_ON ? `<div class="row"><div><p class="k">${tl('facing')}</p><p class="v">${facingText(p)}</p></div></div>` : ''}
      ${sold || staff ? '' : `<div class="row"><div><p class="k">${tl('price')}</p><p class="v">${tl('onReq')}</p></div></div>`}
    </div>
    ${FACING_ON && FACING_NOTE_ON ? `<p class="fnote">${tl('fnote')}</p>` : ''}`;
  c.hidden = false; panel.classList.add('has-card'); panel.classList.remove('open');
  if (isDesk()) c.scrollIntoView({ block: 'nearest' }); else panel.scrollTop = 0;
}
function updateEnquire() {
  const e = $('#enquire'), p = S.sel ? byNo[S.sel] : null;
  // one Enquire element at a time: the card carries it while a plot is open
  e.style.display = p ? 'none' : '';
  e.href = p && p.status !== 'sold' ? waLink(MSG.plot(p.no)) : waLink(MSG.gen());
  e.querySelector('.e1').textContent = p && p.status !== 'sold' ? tl('wa.plotBtn', { no: p.no }) : tl('wa.btn');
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
  const row = ([i, t, sub]) => `<li class="tile"><span class="tv"><img src="${B}assets/am-${esc(i)}.webp" alt="" width="120" height="84"></span><b>${esc(tx(t))}</b>${sub ? `<span>${esc(tx(sub))}</span>` : ''}</li>`;
  // 8 features = Infrastructure (first 4) + Amenities (last 4), as on the Mythri site; 4 or fewer = one list
  const am = SITECFG.amenities || [], split = am.length > 4;
  $('#infraList').innerHTML = (split ? am.slice(0, 4) : am).map(row).join('');
  $('#amenList').innerHTML = split ? am.slice(4).map(row).join('') : '';
  $('#amenH').hidden = $('#amenList').hidden = !split;
  const N = SITECFG.nearby; if (!N) return;
  if (N.directions) { const d = $('#dirBtn'); d.href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(N.directions); d.hidden = false; }
  const feat = (N.landmarks || []).map(([img, t, sub, d, k]) => `<div class="feat${k ? ' ' + esc(k) : ''}"><span class="fv"><img src="${B}assets/${esc(img)}" alt="" width="88" height="64"></span><span class="gt"><b>${esc(t)}</b><span>${esc(sub)}</span><em class="fd">${esc(d)}</em></span></div>`).join('');
  $('#nearList').innerHTML = (feat ? `<h2 class="lh">${tl('landmarks')}</h2>${feat}` : '') + (N.groups || []).map(([h, items]) => `<h2 class="lh">${esc(h)}</h2><ul class="grp near">${items.map(([i, c, t, sub, d]) =>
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
function toast(t, ms = 2600) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), ms); }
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
    if (byNo[v]) { select(v, { fly: true }); q.blur(); } else msg(tl('noPlot', { no: q.value.trim() }));
  });
  $('#list').addEventListener('click', e => { const b = e.target.closest('[data-no]'); if (b && !quickTap(b.dataset.no)) select(b.dataset.no, { fly: true }); });
  $('#card').addEventListener('click', async e => {
    if (e.target.closest('[data-close]')) { deselect(); return; }
    if (staffCardClick(e)) return;
    if (e.target.closest('[data-sim]')) { simOpen = !simOpen; renderCard(); return; }
    const go = e.target.closest('[data-go]'); if (go) { simOpen = false; select(go.dataset.go, { fly: true }); return; }
    if (e.target.closest('[data-share]')) {
      const no = S.sel, url = location.origin + location.pathname + '?plot=' + encodeURIComponent(no);
      if (navigator.share && coarse) { try { await navigator.share({ title: tl('shareTitle', { no, name: SITECFG.name }), text: tl('shareText', { no, name: SITECFG.name }), url }); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); } catch (err) { const t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { } t.remove(); }
      toast(tl('copied', { no }));
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); setTab('plots', { open: false }); openSheet(true); q.focus(); }
    if (e.key === 'Escape') { if ($('#modal') && !$('#modal').hidden) closeModal(); else if (S.sel) deselect(); else openSheet(false); }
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
  const svg = svgEl('svg', { class: 'map', role: 'img', 'aria-label': tl('planAria'), 'data-i18n-aria': 'planAria' }, host);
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
    const a = p2r(r.a), b = p2r(r.b), el = svgEl('text', { class: 'rlab' }, g); el.textContent = roadTx(r.label);
    return { el, label: r.label, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ang: uprightDeg({ x: b.x - a.x, y: b.y - a.y }), len: Math.hypot(b.x - a.x, b.y - a.y), chars: String(el.textContent).length };
  });
  // fixed map furniture
  host.insertAdjacentHTML('beforeend', `<div class="mapctl">
      <button type="button" id="zIn" aria-label="${tl('zin')}" data-i18n-aria="zin"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button>
      <button type="button" id="zOut" aria-label="${tl('zout')}" data-i18n-aria="zout"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 10h12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button>
      <button type="button" id="fitBtn" aria-label="${tl('fit')}" data-i18n-aria="fit" title="${tl('fitT')}" data-i18n-title="fitT"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </div>
    <div class="p2n" role="img" aria-label="${tl('northArrow')}" data-i18n-aria="northArrow"><svg width="44" height="44" viewBox="0 0 40 40" aria-hidden="true"><g id="p2north" transform="rotate(0 20 20)"><path d="M20 6 L24 20 L16 20 Z" fill="#D9402F"/><path d="M20 34 L24 20 L16 20 Z" fill="#B9B9BF"/></g><text x="20" y="3" text-anchor="middle" dominant-baseline="central" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-weight="700" font-size="0" fill="var(--fg)" id="p2n">N</text></svg></div>
    <div class="sheetbar"><div class="nscale"><svg id="scaleSvg" width="96" height="20" aria-hidden="true"></svg></div><div class="legend"><span data-i18n="c.available"><i class="a"></i>${tl('c.available')}</span><span data-i18n="c.sold"><i class="s"></i>${tl('c.sold')}</span><span id="lgH" data-i18n="c.hold"><i class="h"></i>${tl('c.hold')}</span></div></div>`);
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
    if (!ptrs.size && moved <= 6 && downNo) { const no = downNo; downNo = null; if (quickTap(no)) return; if (S.sel === no) deselect(); else select(no, { fly: false }); }
  };
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  host.addEventListener('wheel', e => { e.preventDefault(); cancelAnimationFrame(P2.anim); zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0016))); }, { passive: false });
  host.addEventListener('pointerover', e => { const t = e.target.closest('[data-no]'); if (!t || ptrs.size || coarse) return; const p = byNo[t.dataset.no], tp = $('#tip'); tp.textContent = `${tl('plot', { no: p.no })} · ${cnt(p.cents)} · ${stLabel(p.status)}`; tp.style.opacity = 1; });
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

/* ================= staff mode ================= */
// Ported from the Mythri Enclave app (index.html staff section): name + 4-digit password login, 3-way status,
// "When I tap a plot" quick-mark mode, token form, token & payments, venture settings. Customers see none of it.
const I_XS = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const I_CHEV = '<svg class="chev" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ST_KEYS = ['available', 'hold', 'sold'];
const MHD = t => `<div class="mhd"><h3>${t}</h3><button type="button" class="mx" data-mclose aria-label="Close">${I_XS}</button></div>`;
const FIELD = (id, label, attrs = '', no = '') => `<label class="fld"><span>${label}${no ? ` <i class="pno" title="Row ${no} on the Patram">${no}</i>` : ''}</span><input id="${id}" ${attrs}></label>`;
const MODE_SEL = id => `<label class="fld"><span>${id === 'f-mode' ? 'Token paid by' : 'Paid by'}</span><select id="${id}">${P.MODES.map(m => `<option>${m}</option>`).join('')}</select></label>`;

function staffBoot() {
  if (!ADMIN) return;
  $('#staffbar').addEventListener('click', e => {
    if (e.target.closest('[data-menu]')) openStaffMenu();
    else if (e.target.closest('[data-stop]')) { STF.quick = null; drawStaff(); toast('Tap a plot to see its details and status.'); }
    else if (e.target.closest('[data-out]')) signOut('You are logged out.');
  });
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-mclose]')) closeModal(); });
  drawStaff();
  if (!STF.on) { showGate('Admin tools are not set up for this venture yet.', true); return; }
  if (who()) loadAllBuyers(true); else showGate();
}
function drawStaff() {
  const bar = $('#staffbar'), w = who();
  document.body.classList.toggle('is-staff', !!w);
  if (!w) { STF.quick = null; bar.hidden = true; bar.innerHTML = ''; return; }
  bar.hidden = false;
  bar.innerHTML = STF.quick
    ? `<button type="button" class="sb-m q" data-menu aria-label="Marking plots ${STATUS_LABEL[STF.quick]} on tap. Open staff options."><i class="sw ${STF.quick}"></i><span>Tap plots: <b>${STATUS_LABEL[STF.quick]}</b></span></button><button type="button" class="sb-x" data-stop>Stop</button>`
    : `<button type="button" class="sb-m" data-menu aria-label="Staff options"><i class="dot"></i><span>Staff · <b>${esc(w.name)}</b></span></button><button type="button" class="sb-x" data-out>Log out</button>`;
}
function signOut(msg) {
  P.setStaff(null); STF.quick = null; STF.buy = {};
  closeModal(); drawStaff(); renderCard(); deselect();
  showGate(msg);   // logging out returns to the admin login, never to the customer page
}
const handle401 = e => { if (e && e.status === 401) { signOut(e.message || 'Your staff login has expired. Log in again.'); return true; } return false; };

/* ---- modal (bottom sheet on phones, dialog on desktop) ---- */
function showModal(html, focus) {
  const m = $('#modal'); clearTimeout(closeModal.t);
  m.innerHTML = html; m.hidden = false;
  requestAnimationFrame(() => m.classList.add('on'));
  const f = focus ? m.querySelector(focus) : null;
  if (f && !coarse) setTimeout(() => f.focus(), 60); else if (f) setTimeout(() => f.focus(), 280);
  return m.firstElementChild;
}
function closeModal() {
  const m = $('#modal'); if (m.hidden) return;
  m.classList.remove('on'); clearTimeout(closeModal.t);
  closeModal.t = setTimeout(() => { m.hidden = true; m.innerHTML = ''; }, 200);
}

/* ---- admin login: a full-screen gate shown whenever there is no saved session for this venture ---- */
function showGate(msg, noForm) {
  const g = $('#gate'); if (!g) return;
  g.hidden = false; document.body.classList.add('gated');
  $('#gName').textContent = SITECFG ? SITECFG.name : '';
  const f = $('#gForm'), err = $('#gErr'), nm = $('#gNm'), pin = $('#gPin'), btn = $('#gGo');
  f.hidden = !!noForm; err.hidden = !msg; err.textContent = msg || '';
  nm.value = ''; pin.value = '';
  if (!showGate.wired) {
    showGate.wired = true;
    let busy = false;
    const fail = t => { err.hidden = false; err.textContent = t; };
    async function go() {
      if (busy) return;
      const name = P.cleanName(nm.value), code = pin.value.replace(/\D/g, '');
      if (name.length < 2) { fail('Enter your full name first. It shows on every change you make.'); nm.focus(); return; }
      if (code.length !== 4) { fail('Enter all 4 digits of the password.'); pin.focus(); return; }
      busy = true; btn.disabled = true; btn.textContent = 'Checking…'; err.hidden = true;
      try {
        await P.login(name, code);
        g.hidden = true; document.body.classList.remove('gated'); nm.value = pin.value = '';
        drawStaff(); renderCard(); loadAllBuyers(false);
        toast('Admin mode on. Tap a plot to change its status or fill a token form.', 3600);
      } catch (e) { fail(e.message); pin.value = ''; pin.focus(); }
      finally { busy = false; btn.disabled = false; btn.textContent = 'Log in'; }
    }
    f.onsubmit = e => { e.preventDefault(); go(); };
    pin.addEventListener('input', () => { pin.value = pin.value.replace(/\D/g, '').slice(0, 4); err.hidden = true; if (pin.value.length === 4 && P.cleanName(nm.value).length >= 2) go(); });
    nm.addEventListener('input', () => { err.hidden = true; });
  }
  if (!noForm) setTimeout(() => nm.focus(), 60);
}

/* ---- staff menu ---- */
function openStaffMenu() {
  const w = who(); if (!w) { showGate(); return; }
  const c = { available: 0, hold: 0, sold: 0 }; plots.forEach(p => c[p.status]++);
  const opt = (q, label, sub) => `<button type="button" data-q="${q}" aria-pressed="${(STF.quick || '') === q}"><i class="sw ${q || 'det'}"></i><span><b>${label}</b><small>${sub}</small></span></button>`;
  const m = showModal(`<div class="mcard">${MHD('Staff')}
    <p class="hint">Logged in as <b>${esc(w.name)}</b>. Every change shows on everyone's map within a few seconds.</p>
    <div class="tally"><span><b>${c.available}</b><i class="sw available"></i>Available</span><span><b>${c.hold}</b><i class="sw hold"></i>On hold</span><span><b>${c.sold}</b><i class="sw sold"></i>Sold</span></div>
    <p class="sec">When I tap a plot</p>
    <div class="qm" role="group" aria-label="When I tap a plot">${opt('', 'Show details', 'Size, status and token form')}${opt('available', 'Mark available', 'One tap per plot')}${opt('hold', 'Mark on hold', 'One tap per plot')}${opt('sold', 'Mark sold', 'One tap per plot')}</div>
    <div class="mlinks"><a class="mlink" href="${B}staff.html"><span>Buyers & payments<small>List, dues, Excel, Google Sheet</small></span>${I_CHEV}</a><button type="button" class="mlink" data-vset><span>Venture settings<small>Survey no., panchayat, seller, receipt no.</small></span>${I_CHEV}</button>${SITECFG.hub ? `<a class="mlink" href="${esc(hubUrl())}"><span>All PRID ventures<small>Switch to another venture's map</small></span>${I_CHEV}</a>` : ''}</div>
    <div class="macts"><button type="button" class="ghost" data-out>Log out</button></div></div>`);
  m.querySelectorAll('.qm button').forEach(b => b.onclick = () => {
    STF.quick = b.dataset.q || null; drawStaff(); closeModal();
    if (STF.quick && S.sel) deselect();
    toast(STF.quick ? `Tap plots to mark them ${STATUS_LABEL[STF.quick].toLowerCase()}. Tap Stop at the top when done.` : 'Tap a plot to see its details and status.', 3600);
  });
  m.querySelector('[data-vset]').onclick = openSettings;
  m.querySelector('[data-out]').onclick = () => signOut('You are logged out.');
}

/* ---- status ---- */
function localStatus(no, s) { const raw = S.statusRaw || (S.statusRaw = {}); if (s === 'available') delete raw[no]; else raw[no] = s; if (byNo[no]) byNo[no].status = s; }
async function setStatus(no, s) {
  const w = who(), p = byNo[no]; if (!w || !p || STF.pending.has(no)) return;
  const was = p.status, r = STF.buy[no];
  if (was === s) { toast(`Plot ${no} is already ${STATUS_LABEL[s].toLowerCase()}.`); return; }
  if (was === 'sold' && r && r.buyer) { toast(`Plot ${no} has a token form. Open “Token & payments” and cancel the booking first.`, 4200); return; }
  const prevMeta = S.meta[no];
  localStatus(no, s); STF.pending.add(no); S.meta[no] = { at: new Date().toISOString(), by: w.name }; onStatusChange();
  try {
    const j = await P.call('plots/' + encodeURIComponent(no), { body: { status: s } });
    S.meta[no] = { at: j.at || S.meta[no].at, by: j.by || w.name };
    toast(s === 'available' ? `Plot ${no} is available again.` : `Plot ${no} marked ${STATUS_LABEL[s].toLowerCase()}. Everyone sees it now.`);
  } catch (e) {
    localStatus(no, was); S.meta[no] = prevMeta;
    if (!handle401(e)) toast(e.message || 'That change did not save. Check your connection and try again.', 4200);
  } finally { STF.pending.delete(no); onStatusChange(); }
}

/* ---- buyers ---- */
async function loadBuyer(no) {
  const j = await P.api('buyers/' + encodeURIComponent(no));
  STF.buy[no] = { buyer: j.buyer || null, payments: j.payments || [], settings: j.settings || {} };
  return STF.buy[no];
}
async function refreshBuyer(no) {
  const sig = r => r && r.buyer ? JSON.stringify([r.buyer, r.payments]) : '';
  const before = sig(STF.buy[no]);
  try { await loadBuyer(no); } catch (e) { handle401(e); return; }
  if (S.sel === no && sig(STF.buy[no]) !== before) renderCard();
}
async function loadAllBuyers(boot) {
  try {
    const j = await P.api('buyers');
    STF.buy = {};
    for (const b of j.buyers || []) STF.buy[b.no] = { buyer: b, payments: (j.payments || []).filter(p => p.no === b.no), settings: j.settings || {} };
    if (S.sel) renderCard();
    const due = (j.buyers || []).map(b => P.dueState(b, STF.buy[b.no].payments)).filter(Boolean);
    const over = due.filter(d => d.level === 'over').length, soon = due.length - over;
    if (over || soon) toast(`${over ? over + ' payment' + (over > 1 ? 's' : '') + ' overdue' : ''}${over && soon ? ' · ' : ''}${soon ? soon + ' due this week' : ''}. See Staff › Buyers & payments.`, 6000);
    else if (boot) toast(`Staff mode · ${who().name}`);
  } catch (e) { if (!handle401(e) && boot) toast(e.message, 4200); }
}

/* ---- plot card, staff part ---- */
function staffBlock(p) {
  const r = STF.buy[p.no], tok = !!(r && r.buyer), mt = S.meta[p.no] || {}, busy = STF.pending.has(p.no);
  let h = '';
  if (tok) {
    const b = r.buyer, m = P.money(b, r.payments), ds = P.dueState(b, r.payments);
    h += `<div class="buyer"><div><p class="k">Buyer</p><p class="v">${esc(b.buyer)}</p><p class="bm">Token no. ${esc(b.receipt)}${ds ? ` · <em class="${ds.level}">${ds.text}</em>` : ''}</p></div><div class="bal"><p class="k">Balance</p><p class="v">${P.inr(m.balance)}</p></div></div>`;
  }
  h += `<div class="setst" role="group" aria-label="Set plot status">${ST_KEYS.map(k => `<button type="button" data-st="${k}" class="${k}" aria-pressed="${p.status === k}"${busy ? ' disabled' : ''}><i class="sw ${k}"></i>${STATUS_LABEL[k]}</button>`).join('')}</div>`;
  if (busy || mt.at) h += `<p class="upd">${busy ? 'Saving…' : `Updated ${P.ago(mt.at)}${mt.by ? ' by ' + esc(mt.by) : ''}`}</p>`;
  const row = (attrs, t, sub, cls = '') => `<${attrs.startsWith('href') ? 'a' : 'button type="button"'} class="srow${cls}" ${attrs}><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>${I_CHEV}</${attrs.startsWith('href') ? 'a' : 'button'}>`;
  if (!tok) h += `<div class="sgrp">${row('data-tf', 'Token form', 'New token. Saving marks the plot sold.')}</div>`;
  else {
    const b = r.buyer, m = P.money(b, r.payments);
    h += `<div class="sgrp">${row('data-tp', 'Token & payments', `Paid ${P.inr(m.paid)} of ${P.inr(m.total)}`)}${row('data-tf', 'Token form', 'Edit buyer, price and dates')}${row(`href="${B}print.html?no=${encodeURIComponent(p.no)}" target="_blank" rel="noopener"`, 'Print Patram', 'Telugu token receipt, A4 or A5')}${row(`href="${esc(P.waLink(b.phone, P.receiptText(SITECFG, b, r.payments)))}" target="_blank" rel="noopener"`, 'Share receipt on WhatsApp', b.phone ? 'Sends the buyer their receipt link' : 'No mobile saved. Pick the chat in WhatsApp.')}${row('data-cancel', 'Cancel booking', 'Deletes the token and payments', ' danger')}</div>`;
  }
  return h;
}
function staffCardClick(e) {
  if (!who() || !S.sel) return false;
  const no = S.sel, t = e.target, st = t.closest('[data-st]');
  if (st) { setStatus(no, st.dataset.st); return true; }
  if (t.closest('[data-tf]')) { openTokenForm(no); return true; }
  if (t.closest('[data-tp]')) { openDone(no); return true; }
  if (t.closest('[data-cancel]')) { confirmCancel(no); return true; }
  return false;
}

/* ---- token form (same fields and rules as Mythri) ---- */
async function openTokenForm(no) {
  showModal(`<div class="mcard">${MHD(`Token form · Plot ${esc(no)}`)}<p class="mload">Loading…</p></div>`);
  let rec;
  try { rec = await loadBuyer(no); } catch (e) { if (!handle401(e)) toast(e.message); closeModal(); return; }
  const p = byNo[no], b = rec.buyer || {}, st = rec.settings || {}, isNew = !rec.buyer;
  const v = (k, d = '') => esc(b[k] ?? d);
  const f = showModal(`<form class="mcard" id="tf" autocomplete="off" novalidate>
    ${MHD(`${isNew ? 'New token' : 'Token'} · Plot ${esc(no)}`)}
    <div class="chips"><span class="chip">Receipt no. ${isNew ? esc(st.next_receipt || 1) + ' (auto)' : esc(b.receipt)}</span><span class="chip">${cents(p.cents)} cents on the plan</span></div>
    <div class="grid2">${FIELD('f-date', 'Date', `type="date" value="${v('date', P.today())}"`)}${FIELD('f-agree', 'Agreement date', `type="date" value="${v('agreement_date', P.today())}"`, '7')}</div>
    <p class="sec">Land</p>
    ${FIELD('f-survey', 'Survey number', `value="${v('survey', st.survey || '')}"`, '1')}
    <div class="grid2">${FIELD('f-panch', 'Panchayat', `value="${v('panchayat', st.panchayat || '')}"`, '2')}${FIELD('f-seller', 'Seller name', `value="${v('seller', st.seller || '')}"`, '3')}</div>
    <p class="sec">Buyer</p>
    ${FIELD('f-buyer', 'Buyer name', `value="${v('buyer')}" required maxlength="120" autocomplete="off"`, '4')}
    <div class="grid2">${FIELD('f-phone', 'Mobile number', `type="tel" inputmode="tel" value="${v('phone')}" maxlength="15" placeholder="10-digit mobile"`)}${FIELD('f-aadhaar', 'Aadhaar no.', `inputmode="numeric" value="${v('aadhaar')}" maxlength="14" placeholder="Optional"`)}</div>
    ${FIELD('f-addr', 'Address', `value="${v('address')}" maxlength="300"`)}
    <p class="sec">Price and payment</p>
    <div class="grid2">${FIELD('f-cents', 'Cents', `inputmode="decimal" value="${v('cents', (+p.cents).toFixed(3))}"`, '5')}${FIELD('f-rate', 'Rate per cent (₹)', `inputmode="numeric" value="${b.rate ? Math.round(b.rate) : ''}" placeholder="e.g. 300000" required`, '6')}</div>
    <div class="calc" id="f-total"></div>
    <div class="grid2">${FIELD('f-adv', 'Advance for land (₹)', `inputmode="numeric" value="${b.advance ? Math.round(b.advance) : ''}"`, '8')}${FIELD('f-token', 'Token advance paid (₹)', `inputmode="numeric" value="${b.token ? Math.round(b.token) : ''}" ${isNew ? '' : 'readonly'}`, '9')}</div>
    <p class="words" id="f-advw"></p>
    ${isNew ? `<div class="grid2">${MODE_SEL('f-mode')}${FIELD('f-ref', 'Reference no.', 'placeholder="UPI / cheque no."')}</div>` : '<p class="hint">The token advance is already recorded as a payment. Add more money with “Add payment”.</p>'}
    ${FIELD('f-due', 'Full payment due date', `type="date" value="${v('due_date')}"`, '10')}
    <p class="sec">Witnesses</p>
    <div class="grid2">${FIELD('f-w1', 'Witness 1', `value="${v('witness1')}" maxlength="80"`)}${FIELD('f-w2', 'Witness 2', `value="${v('witness2')}" maxlength="80"`)}</div>
    <p class="err" role="alert" hidden></p>
    <div class="macts"><button type="submit" class="pri">${isNew ? 'Save and mark plot sold' : 'Save changes'}</button><button type="button" data-mclose>Cancel</button></div>
    ${isNew ? '' : '<button type="button" class="link danger" id="f-cancel">Cancel this booking…</button>'}
  </form>`, isNew ? '#f-buyer' : null);
  const num = id => Number(String(f.querySelector(id).value).replace(/[, ₹]/g, '')) || 0, err = f.querySelector('.err');
  const calc = () => {
    const tot = Math.round(num('#f-rate') * num('#f-cents'));
    f.querySelector('#f-total').innerHTML = tot ? `Total price <b>${P.inr(tot)}</b><small>${P.words(tot)}</small>` : 'Enter the rate per cent to see the total price.';
    const adv = num('#f-adv'), tk = num('#f-token'); f.querySelector('#f-advw').innerHTML = [adv ? `Advance for land: ${P.words(adv)}` : '', tk ? `Token advance: ${P.words(tk)}` : ''].filter(Boolean).join('<br>');
  };
  f.addEventListener('input', e => { calc(); err.hidden = true; if (e.target.removeAttribute) e.target.removeAttribute('aria-invalid'); }); calc();
  const cx = f.querySelector('#f-cancel'); if (cx) cx.onclick = () => confirmCancel(no);
  f.onsubmit = async e => {
    e.preventDefault();
    const btn = f.querySelector('.pri'); if (btn.disabled) return;
    const val = id => f.querySelector(id) ? f.querySelector(id).value : '';
    const bad = (t, id) => { err.hidden = false; err.textContent = t; f.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid')); const el = f.querySelector(id); if (el) { el.setAttribute('aria-invalid', 'true'); (el.closest('.grid2') || el.closest('.fld')).after(err); el.focus({ preventScroll: true }); err.scrollIntoView({ block: 'center' }); } };
    const digits = id => String(f.querySelector(id).value).replace(/\D/g, '');
    if (!f.querySelector('#f-buyer').value.trim()) return bad('Buyer name is required.', '#f-buyer');
    let ph = digits('#f-phone'); if (ph.length === 12 && ph.startsWith('91')) ph = ph.slice(2);
    if (ph && ph.length !== 10) return bad('Mobile number should be 10 digits.', '#f-phone');
    if (digits('#f-aadhaar') && digits('#f-aadhaar').length !== 12) return bad('Aadhaar number should be 12 digits.', '#f-aadhaar');
    if (!num('#f-cents')) return bad('Enter the cents.', '#f-cents');
    if (!num('#f-rate')) return bad('Enter the rate per cent.', '#f-rate');
    const tot = Math.round(num('#f-rate') * num('#f-cents'));
    if (num('#f-token') > tot) return bad(`The token advance is more than the total price of ${P.inr(tot)}.`, '#f-token');
    if (num('#f-adv') > tot) return bad(`The advance for land is more than the total price of ${P.inr(tot)}.`, '#f-adv');
    if (val('#f-due') && val('#f-date') && val('#f-due') < val('#f-date')) return bad('The full payment due date is before the token date.', '#f-due');
    btn.disabled = true; btn.textContent = 'Saving…';
    const body = {
      date: val('#f-date'), agreement_date: val('#f-agree'), survey: val('#f-survey'), panchayat: val('#f-panch'), seller: val('#f-seller'),
      buyer: val('#f-buyer'), phone: ph, aadhaar: digits('#f-aadhaar'), address: val('#f-addr'),
      cents: num('#f-cents'), rate: num('#f-rate'), advance: num('#f-adv'), token: num('#f-token'), due_date: val('#f-due'),
      witness1: val('#f-w1'), witness2: val('#f-w2'), mode: val('#f-mode'), ref: val('#f-ref'),
    };
    try {
      const r = await P.api('buyers/' + encodeURIComponent(no), { body });
      localStatus(no, 'sold'); S.meta[no] = { at: new Date().toISOString(), by: who().name };
      await loadBuyer(no).catch(() => { }); onStatusChange();
      toast(isNew ? `Token no. ${r.receipt} saved. Plot ${no} is now sold.` : 'Token updated.', 3600);
      openDone(no);
    } catch (x) { if (handle401(x)) return; err.hidden = false; err.textContent = x.message; btn.disabled = false; btn.textContent = isNew ? 'Save and mark plot sold' : 'Save changes'; }
  };
}

/* ---- token & payments ---- */
function openDone(no) {
  const r = STF.buy[no]; if (!r || !r.buyer) { openTokenForm(no); return; }
  const b = r.buyer, m = P.money(b, r.payments), ds = P.dueState(b, r.payments);
  const el = showModal(`<div class="mcard">${MHD(`Plot ${esc(no)} · ${esc(b.buyer)}`)}
    <div class="chips"><span class="chip">Token no. ${esc(b.receipt)}</span>${b.due_date ? `<span class="chip">Due ${P.fmtDate(b.due_date)}</span>` : ''}${ds ? `<span class="chip ${ds.level}">${ds.text}</span>` : ''}</div>
    <div class="money"><div><small>Total</small><b>${P.inr(m.total)}</b></div><div><small>Paid</small><b>${P.inr(m.paid)}</b></div><div class="bal"><small>Balance</small><b>${P.inr(m.balance)}</b></div></div>
    <p class="sec">Payments</p>
    <ul class="paylist">${r.payments.map(x => `<li><span class="pd"><b>${P.inr(x.amount)}</b><small>${P.fmtDate(x.date)} · ${esc(x.mode)}${x.ref ? ' · ' + esc(x.ref) : ''}${x.note ? ' · ' + esc(x.note) : ''}${x.by ? ' · by ' + esc(x.by) : ''}</small></span><button type="button" class="pdel" data-del="${esc(x.id)}" aria-label="Delete the ${P.inr(x.amount)} payment of ${P.fmtDate(x.date)}">Delete</button></li>`).join('') || '<li class="none">No payments recorded yet.</li>'}</ul>
    <div class="macts"><button type="button" class="pri" data-pay>Add payment</button><button type="button" data-edit>Edit token form</button></div>
    <div class="mlinks"><a class="mlink" href="${B}print.html?no=${encodeURIComponent(no)}" target="_blank" rel="noopener"><span>Print Patram<small>Telugu token receipt, A4 or A5</small></span>${I_CHEV}</a><a class="mlink" href="${esc(P.waLink(b.phone, P.receiptText(SITECFG, b, r.payments)))}" target="_blank" rel="noopener"><span>Share receipt on WhatsApp<small>${b.phone ? 'Sends the buyer their receipt link' : 'No mobile saved. Pick the chat in WhatsApp.'}</small></span>${I_CHEV}</a></div></div>`);
  el.querySelector('[data-pay]').onclick = () => openPayment(no);
  el.querySelector('[data-edit]').onclick = () => openTokenForm(no);
  el.querySelectorAll('[data-del]').forEach(bt => bt.onclick = () => {
    const li = bt.closest('li'), x = r.payments.find(q => String(q.id) === bt.dataset.del);
    li.classList.add('ask');
    li.innerHTML = `<span class="pd"><b>Delete this ${P.inr(x ? x.amount : 0)} payment?</b><small>It comes off the paid total. This can't be undone.</small></span><span class="yn"><button type="button" class="danger-pri" data-yes>Delete</button><button type="button" data-no>Keep</button></span>`;
    li.querySelector('[data-no]').onclick = () => openDone(no);
    li.querySelector('[data-yes]').onclick = async ev => {
      ev.currentTarget.disabled = true;
      try { await P.api(`payments/${encodeURIComponent(no)}/delete`, { body: { id: Number(bt.dataset.del) } }); await loadBuyer(no); toast('Payment deleted.'); openDone(no); if (S.sel === no) renderCard(); }
      catch (e) { if (!handle401(e)) toast(e.message, 4200); openDone(no); }
    };
  });
}
function openPayment(no) {
  const r = STF.buy[no], m = r && r.buyer ? P.money(r.buyer, r.payments) : null;
  const f = showModal(`<form class="mcard" id="pf" novalidate>${MHD(`Add payment · Plot ${esc(no)}`)}
    ${m ? `<p class="hint">Balance now ${P.inr(m.balance)}</p>` : ''}
    <div class="grid2">${FIELD('p-amt', 'Amount received (₹)', `inputmode="numeric" required ${m && m.balance ? `placeholder="${Math.round(m.balance)}"` : ''}`)}${FIELD('p-date', 'Date', `type="date" value="${P.today()}"`)}</div>
    <p class="words" id="p-w"></p>
    <div class="grid2">${MODE_SEL('p-mode')}${FIELD('p-ref', 'Reference no.', 'placeholder="Optional"')}</div>
    ${FIELD('p-note', 'Note', 'placeholder="e.g. 2nd instalment" maxlength="120"')}
    <p class="err" role="alert" hidden></p>
    <div class="macts"><button type="submit" class="pri">Save payment</button><button type="button" data-back>Back</button></div></form>`, '#p-amt');
  const err = f.querySelector('.err');
  f.querySelector('[data-back]').onclick = () => openDone(no);
  f.querySelector('#p-amt').oninput = e => { err.hidden = true; f.querySelector('#p-w').textContent = P.words(String(e.target.value).replace(/[, ₹]/g, '')); };
  f.onsubmit = async e => {
    e.preventDefault();
    const btn = f.querySelector('.pri'); if (btn.disabled) return;
    const amt = Number(String(f.querySelector('#p-amt').value).replace(/[, ₹]/g, '')) || 0;
    if (!amt) { err.hidden = false; err.textContent = 'Enter the amount received.'; f.querySelector('#p-amt').focus(); return; }
    if (m && m.total && amt > m.balance) { err.hidden = false; err.textContent = m.balance ? `That is more than the balance of ${P.inr(m.balance)}. Check the amount.` : 'This plot is fully paid. There is no balance left to receive.'; f.querySelector('#p-amt').focus(); return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await P.api('payments/' + encodeURIComponent(no), { body: { amount: amt, date: f.querySelector('#p-date').value, mode: f.querySelector('#p-mode').value, ref: f.querySelector('#p-ref').value, note: f.querySelector('#p-note').value } });
      await loadBuyer(no); toast('Payment saved.'); openDone(no); if (S.sel === no) renderCard();
    } catch (x) { if (handle401(x)) return; err.hidden = false; err.textContent = x.message; btn.disabled = false; btn.textContent = 'Save payment'; }
  };
}
function confirmCancel(no) {
  const r = STF.buy[no], b = r && r.buyer;
  const el = showModal(`<div class="mcard">${MHD(`Cancel booking · Plot ${esc(no)}`)}
    <p class="hint">Delete the token${b ? ` for <b>${esc(b.buyer)}</b> (no. ${esc(b.receipt)})` : ''}, all its payments, and make Plot ${esc(no)} available again? This can't be undone.</p>
    <p class="err" role="alert" hidden></p>
    <div class="macts"><button type="button" class="danger-pri" data-yes>Yes, cancel booking</button><button type="button" data-no>Keep it</button></div></div>`);
  el.querySelector('[data-no]').onclick = () => (b ? openDone(no) : closeModal());
  el.querySelector('[data-yes]').onclick = async ev => {
    const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Cancelling…';
    try {
      await P.api(`buyers/${encodeURIComponent(no)}/cancel`, { body: {} });
      delete STF.buy[no]; localStatus(no, 'available'); S.meta[no] = { at: new Date().toISOString(), by: who().name + ' (token cancelled)' };
      onStatusChange(); closeModal(); toast(`Booking for Plot ${no} cancelled. The plot is available again.`, 3600); loadLive();
    } catch (e) { if (handle401(e)) return; const er = el.querySelector('.err'); er.hidden = false; er.textContent = e.message; btn.disabled = false; btn.textContent = 'Yes, cancel booking'; }
  };
}

/* ---- venture settings ---- */
async function openSettings() {
  showModal(`<div class="mcard">${MHD('Venture settings')}<p class="mload">Loading…</p></div>`);
  let st; try { st = (await P.api('settings')).settings || {}; } catch (e) { if (!handle401(e)) toast(e.message); closeModal(); return; }
  const f = showModal(`<form class="mcard" id="sf" novalidate>${MHD('Venture settings')}
    <p class="hint">These fill in automatically on every new token form for ${esc(SITECFG.name)}.</p>
    ${FIELD('s-survey', 'Survey number', `value="${esc(st.survey || '')}"`, '1')}
    <div class="grid2">${FIELD('s-panch', 'Panchayat', `value="${esc(st.panchayat || '')}"`, '2')}${FIELD('s-seller', 'Seller name', `value="${esc(st.seller || '')}"`, '3')}</div>
    ${FIELD('s-partners', 'Partners (signature line)', `value="${esc(st.partners || '')}" placeholder="Names printed under the partners' signature"`)}
    ${FIELD('s-next', 'Next token receipt number', `inputmode="numeric" value="${esc(st.next_receipt || 1)}"`)}
    <p class="hint">Set this to continue from the last number in the paper token book.</p>
    <p class="err" role="alert" hidden></p>
    <div class="macts"><button type="submit" class="pri">Save settings</button><button type="button" data-mclose>Cancel</button></div></form>`);
  f.onsubmit = async e => {
    e.preventDefault();
    const btn = f.querySelector('.pri'); if (btn.disabled) return; btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await P.api('settings', { body: { survey: f.querySelector('#s-survey').value, panchayat: f.querySelector('#s-panch').value, seller: f.querySelector('#s-seller').value, partners: f.querySelector('#s-partners').value, next_receipt: f.querySelector('#s-next').value } });
      closeModal(); toast('Settings saved.');
    } catch (x) { if (handle401(x)) return; const er = f.querySelector('.err'); er.hidden = false; er.textContent = x.message; btn.disabled = false; btn.textContent = 'Save settings'; }
  };
}

// debug/QA hook (read-only)
window.__prid = { get state() { return { site: SITECFG?.id, sel: S.sel, liveOk: S.liveOk, plots: plots.length }; }, select: no => select(no, { fly: true }), plot: no => { const p = byNo[no]; return p && { no: p.no, cents: p.cents, status: p.status, facing: p.facing, corner: p.corner, bearing: p.bearing }; }, all: () => plots.map(p => [p.no, p.facing, p.corner ? 'C' : '']) };

applyStatic();
if (!ADMIN && $('#lang')) $('#lang').addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
boot().catch(err => { console.error(err); loadFailed(); });
