// today-tab.mjs: the TODAY tab (V2.24.1), the first and default screen of the board.
// Austin, Dec 2 2026: "the board is huge, analysis paralysis". One page instead of 11 tabs / 66 panels.
// Phase 1 reads ONLY what the board already has: the published feeds under ./data (mrmap, earnings-consensus,
// econ-calendar, spreads), the board's own live lanes (app.js window.radarToday(): live price rows, news, DAS bridge)
// and the chart-bars endpoint through window.radarFetchBars. No new backend, no new data file, no secret.
// Blocks: market line, 1 Watching, 2 Scheduled, 3 My numbers, 4 Ticker box + chart (2M / 10M / 1H / D, the board's shared choice), 5 Why it's moving.
// Pure helpers are exported and covered by the lab test (tests/today-tab.test.mjs); the DOM part runs only in a browser.
import { attachChart, normalizeBars, redraw } from './chart-core.mjs?v=V2.25.4';
import { marketSessionClock, isTradingSession, sessionCloseMinute } from './market-calendar.mjs';

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const K8 = 2 / 9;
const MARKET_ETFS = ['SPY', 'QQQ', 'IWM', 'DIA'];
const BUCKETS = ['MICRO', 'SMALL', 'MID', 'LARGE'];
const BK_LABEL = { MICRO: 'Micro', SMALL: 'Small', MID: 'Mid', LARGE: 'Large' };
const CAPS = [['ALL', 'All caps'], ['LARGE', 'Large'], ['MID', 'Mid'], ['SMALL', 'Small'], ['MICRO', 'Micro']];
const MIN_PRICE = 1;          // $ per share
const MIN_DV_K = 5000;        // $K a day traded = $5M
const PER_SIDE = 5;
const NEWS_MAX = 8;
const NEWS_MAX_AGE_MS = 24 * 3600 * 1000;
const CAP_STORE = 'radar.v2.todayCap';

// ---------- formatting (every number unit-marked; 12-hour MT) ----------
export const fin = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');
export const px = (v) => { v = fin(v); return v == null ? 'n/a' : '$' + (v >= 1000 ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v < 1 ? v.toFixed(4) : v.toFixed(2)); };
export const pct = (v, d = 2) => { v = fin(v); return v == null ? 'n/a' : sg(v) + Math.abs(v).toFixed(d) + '%'; };
export const xa = (v) => { v = fin(v); return v == null ? 'n/a' : sg(v) + Math.abs(v).toFixed(2) + '×'; };
export const capf = (m) => { m = fin(m); return m == null ? 'n/a' : m >= 1e6 ? '$' + (m / 1e6).toFixed(2) + 'T' : m >= 1000 ? '$' + (m / 1000).toFixed(1) + 'B' : '$' + Math.round(m) + 'M'; };
const ud = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
const MT = { timeZone: 'America/Denver' };
function mtParts(ms, opts) { return Object.fromEntries(new Intl.DateTimeFormat('en-US', { ...MT, ...opts }).formatToParts(new Date(ms)).map((p) => [p.type, p.value])); }
export function mtClock(ms) {
  if (!Number.isFinite(ms)) return 'n/a';
  const p = mtParts(ms, { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${p.hour}:${p.minute} ${String(p.dayPeriod).toUpperCase()} MT`;
}
export function mtDay(ms) {
  if (!Number.isFinite(ms)) return 'n/a';
  const p = mtParts(ms, { weekday: 'short', month: 'short', day: 'numeric' });
  return `${p.weekday} ${p.month} ${p.day}`;
}
export function fmtDay(iso) { return iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'n/a'; }
export function hm12(h, m = 0) { const hh = ((Math.floor(h) % 24) + 24) % 24; return `${hh % 12 === 0 ? 12 : hh % 12}:${String(m).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; }
export function ageText(ms, now = Date.now()) {
  if (!Number.isFinite(ms)) return 'n/a';
  const m = Math.max(0, Math.round((now - ms) / 60000));
  return m < 60 ? `${m} min ago` : m < 1440 ? `${(m / 60).toFixed(1)} h ago` : `${(m / 1440).toFixed(1)} days ago`;
}
const ET_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export const etDate = (ms) => ET_FMT.format(new Date(ms));
// A daily bar stamped at UTC midnight is that date; anything else is read in ET (same rule as chart-core).
export const dayKey = (ms) => (ms % 86400000 === 0 ? new Date(ms).toISOString().slice(0, 10) : etDate(ms));
export function nextSession(dateIso) {
  let ms = Date.parse(`${dateIso}T00:00:00Z`);
  for (let n = 0; n < 10; n++) { ms += 86400000; const key = new Date(ms).toISOString().slice(0, 10); if (isTradingSession(key)) return key; }
  return null;
}

// ---------- indicators (daily closes; same definitions as the MR map) ----------
export function emaLast(closes, n = 8) {
  if (!closes.length) return null;
  const k = 2 / (n + 1); let e = closes[0];
  for (let i = 1; i < closes.length; i++) e += k * (closes[i] - e);
  return e;
}
export function wilderAtr(bars, n = 14) {
  if (bars.length < n + 1) return null;
  const tr = bars.map((b, i) => (i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c))));
  let a = tr.slice(1, n + 1).reduce((s, v) => s + v, 0) / n;
  for (let i = n + 1; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n;
  return a;
}
export function wilderRsi(closes, n = 14) {
  if (closes.length < n + 1) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; if (d >= 0) g += d; else l -= d; }
  g /= n; l /= n;
  for (let i = n + 1; i < closes.length; i++) { const d = closes[i] - closes[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
// One market-line tile: completed daily bars before sessionDate + the latest 2m price as today's value.
const ET_HM = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const etMinute = (ms) => { const p = ET_HM.formatToParts(new Date(ms)); return Number(p.find((x) => x.type === 'hour').value) * 60 + Number(p.find((x) => x.type === 'minute').value); };
// regularOnly (after the close): today's price, VWAP and RSI come from regular-session bars only (before 4:00 PM ET).
export function marketLine(dBars, mBars, sessionDate, regularOnly = false) {
  const done = (dBars || []).filter((b) => dayKey(b.t) < sessionDate);
  let m = mBars || [];
  if (regularOnly) m = m.filter((b) => !(etDate(b.t) === sessionDate && etMinute(b.t) >= 960));
  if (done.length < 20 || !m.length) return null;
  const p = m[m.length - 1].c, prev = done[done.length - 1].c;
  const closes = done.map((b) => b.c);
  const e8 = emaLast(closes, 8), atr = wilderAtr(done, 14);
  if (e8 == null || !atr) return null;
  const e8Live = e8 + K8 * (p - e8);
  const today = m.filter((b) => etDate(b.t) === sessionDate);
  let pv = 0, vv = 0;
  for (const b of today) { if (b.v) { pv += ((b.h + b.l + b.c) / 3) * b.v; vv += b.v; } }
  return { p, chg: (p / prev - 1) * 100, x8: (p - e8Live) / atr, vwp: vv ? (p / (pv / vv) - 1) * 100 : null, rsi: wilderRsi([...closes, p], 14), at: m[m.length - 1].t };
}

// ---------- the 2-yr stretch feed (mrmap.json) ----------
export function decodeMr(doc) {
  const cols = doc?.cols || [], by = new Map();
  const bk = Array.isArray(doc?.buckets) && doc.buckets.length ? doc.buckets : BUCKETS;
  for (const r of doc?.rows || []) { const o = {}; cols.forEach((c, i) => { o[c] = r[i]; }); o.bkt = bk[o.bkt] ?? String(o.bkt); by.set(o.t, o); }
  const sectors = Array.isArray(doc?.sectors) ? doc.sectors : [], industries = Array.isArray(doc?.industries) ? doc.industries : [];
  for (const o of by.values()) { o.secName = sectors[o.sec] ?? null; o.indName = industries[o.ind] ?? null; }
  return { by, asof: doc?.asof || null, asofLabel: doc?.asof_label || null, builtMt: doc?.built_mt || null };
}
// Today's reading of one mrmap name. overlay = the feed is older than the current session, so today's live price is
// treated as the next close (EMA8 live = e8 + 2/9 x (p - e8)); otherwise the feed's own close-based values stand.
// Guards (red-team Dec 2): a live print that disagrees with its own change_pct by more than 5 points is a bad print and falls
// back to the close-based reading; ATR is updated Wilder-style with the lower-bound true range |p - close| so the gold test
// uses the same ATR definition as the feed's 2-yr bounds.
export const BAD_PRINT_PTS = 5, MAX_X8 = 8;
// Displayed = not [hidden] AND laid out (the phone shell hides the desktop board with display:none, not the attribute).
export const panelShown = (panel) => !!panel && !panel.hidden && !!panel.getClientRects && panel.getClientRects().length > 0;
// Round 3 (Dec 2): today's REAL true range from today's daily bar (h/l stretched to the live price if it lies outside),
// vs the feed close: max(h - l, |h - close|, |l - close|). Without the bar only a lower bound |p - close| is known.
export function todayTrueRange(bar, prevClose, p) {
  if (!bar || !(prevClose > 0) || fin(bar.h) == null || fin(bar.l) == null) return null;
  const h = p != null ? Math.max(bar.h, p) : bar.h, l = p != null ? Math.min(bar.l, p) : bar.l;
  return Math.max(h - l, Math.abs(h - prevClose), Math.abs(l - prevClose));
}
// Today's daily bar out of a D series: the bar dated sessionDate plus the bar before it. null when today's bar is not there yet.
export function sessionBar(dBars, sessionDate) {
  const bars = dBars || [];
  const i = bars.findIndex((b) => dayKey(b.t) === sessionDate);
  if (i < 0) return null;
  return { h: bars[i].h, l: bars[i].l, c: bars[i].c, prevC: i > 0 ? bars[i - 1].c : null, day: sessionDate };
}
// bar = today's daily bar ({h,l}) or null. exact = the ATR used today's real true range (gold allowed); without it the
// ATR is the lower-bound estimate (too small, so |x8| too big) and the row may never be gold.
// A live price that disagrees with its own change_pct by more than 5 points returns NO price (badPrint): the caller drops the
// row from Watching and the card reads today's daily bar instead. Never the feed's prior-day close or day %.
export function liveReading(r, live, overlay, bar = null) {
  if (!r) return null;
  const closeBased = { p: r.c, chg: fin(r.d1), x8: fin(r.x), e8p: fin(r.e8p), live: false, exact: true };
  if (!overlay || !live || fin(live.price) == null || !(r.atr > 0) || r.e8 == null || !(r.c > 0)) return closeBased;
  const p = Number(live.price), chg = fin(live.change_pct);
  if (chg != null && Math.abs((p / r.c - 1) * 100 - chg) > BAD_PRINT_PTS) return { p: null, chg: null, x8: null, e8p: null, live: false, exact: false, badPrint: true };
  const tr = todayTrueRange(bar, r.c, p), exact = tr != null;
  const e8L = r.e8 + K8 * (p - r.e8), atrL = (13 * r.atr + (exact ? tr : Math.abs(p - r.c))) / 14;
  return { p, chg, x8: (p - e8L) / atrL, e8p: (p / e8L - 1) * 100, live: true, exact, atrToday: atrL };
}
// Ticker card when the live price and change % disagree: Last / Day from today's daily bar vs the prior bar, never the feed.
export function cardPriceFromBar(bar, completed) {
  if (!bar || fin(bar.c) == null || !(bar.prevC > 0)) return { price: null, chg: null, label: 'n/a (price and change disagree)' };
  return { price: bar.c, chg: (bar.c / bar.prevC - 1) * 100, label: completed ? 'regular close' : 'daily bar so far' };
}
// The 2-yr percentile never contradicts the gold flag: at or past the bound it says so.
export function pctlText(o) {
  if (o.ext && o.x8 != null && o.hi != null && o.x8 >= o.hi) return 'past 2-yr high';
  if (o.ext && o.x8 != null && o.lo != null && o.x8 <= o.lo) return 'past 2-yr low';
  return o.pc == null ? 'n/a' : Math.round(o.pc) + '%';
}
// Live prices apply only when the heatmap snapshot is today's session; before 9:30 AM ET it is the prior session.
export const useLive = (mrAsof, sessionDate, snapSession) => !!(sessionDate && sessionDate > (mrAsof || '') && snapSession && snapSession === sessionDate);
export const isExtreme = (r, x8) => x8 != null && r.lo != null && r.hi != null && (x8 >= r.hi || x8 <= r.lo);
// Ranking of all ~2,250 names uses the estimate (no daily bar for each). Then the shown rows are corrected with today's
// daily bar where it has arrived (dayBars: Map ticker -> sessionBar) and re-sorted. Gold only on an exact reading.
export function pickWatching(mr, liveMap, overlay, cap, per = PER_SIDE, dayBars = null) {
  const out = [];
  for (const r of mr.by.values()) {
    if (cap !== 'ALL' && r.bkt !== cap) continue;
    if (!(r.dv >= MIN_DV_K)) continue;
    const live = liveMap.get(r.t);
    if (overlay && !live) continue;       // a stale feed with no live price would rank yesterday's numbers as today's
    const q = liveReading(r, live, overlay);
    if (!q || q.x8 == null || !(q.p >= MIN_PRICE) || Math.abs(q.x8) > MAX_X8) continue;
    out.push({ ...r, ...q, ext: q.exact && isExtreme(r, q.x8) });
  }
  const fix = (o) => {
    const bar = o.live && dayBars ? dayBars.get(o.t) : null;
    if (!bar) return o;
    const r = mr.by.get(o.t), q = liveReading(r, liveMap.get(o.t), overlay, bar);
    return { ...o, ...q, ext: q.exact && isExtreme(r, q.x8) };
  };
  const above = out.filter((o) => o.x8 > 0).sort((a, b) => b.x8 - a.x8).slice(0, per).map(fix).sort((a, b) => b.x8 - a.x8);
  const below = out.filter((o) => o.x8 < 0).sort((a, b) => a.x8 - b.x8).slice(0, per).map(fix).sort((a, b) => a.x8 - b.x8);
  return { above, below, pool: out.length };
}

// ---------- news ("Why it's moving") ----------
const FILLER_PUB = /motley\s*fool|zacks/i;
const FILLER_TITLE = /^why\b.{0,90}\b(stock|shares)\b.{0,60}\btoday\b/i;
export function isFiller(item) {
  const pub = String(item?.source ?? item?.publisher ?? '');
  const title = String(item?.headline ?? item?.title ?? '');
  return FILLER_PUB.test(pub) || FILLER_TITLE.test(title.trim());
}
export function freshNews(items, tickers, now = Date.now(), max = NEWS_MAX) {
  const want = new Set(tickers);
  const seen = new Set(), out = [];
  const rows = (items || []).map((n) => ({ ...n, _t: Date.parse(n?.published_at || '') })).filter((n) => Number.isFinite(n._t));
  rows.sort((a, b) => b._t - a._t);
  for (const n of rows) {
    const t = String(n.ticker || '').toUpperCase();
    const title = String(n.headline ?? n.title ?? '').trim();
    if (!want.has(t) || !title || isFiller(n)) continue;
    if (now - n._t > NEWS_MAX_AGE_MS || n._t - now > 3600000) continue;
    const key = `${t}|${title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ t, title, pub: String(n.source ?? n.publisher ?? ''), at: n._t, url: /^https?:\/\//i.test(String(n.url || '')) ? n.url : null });
    if (out.length >= max) break;
  }
  return out;
}

// ---------- scheduled (earnings + economic calendar feeds the board already publishes) ----------
export function sessionDays(clock) {
  if (!clock) return [];
  const days = [];
  if (!clock.closedDay) days.push(clock.date);
  const nx = nextSession(clock.date);
  if (nx) days.push(nx);
  return days;
}
export function erWhen(row, date) {
  const t = String(row?.time || '');
  const closeEt = sessionCloseMinute(date) ?? 960;
  if (/pre/i.test(t)) return 'before 7:30 AM MT';
  if (/after|post/i.test(t)) { const mt = closeEt - 120; return `after ${hm12(Math.floor(mt / 60), mt % 60)} MT`; }
  return 'time not given';
}
export function scheduleFor(date, cons, econ, spreads, mr, watch) {
  const spBy = new Map(((spreads || {}).earnings || []).map((e) => [String(e.ticker || '').toUpperCase(), e]));
  const ev = ((econ || {}).rows || []).filter((e) => e.date === date).sort((a, b) => String(a.event_time_utc).localeCompare(String(b.event_time_utc)));
  const watchSet = new Set(watch || []);
  const er = ((cons || {}).rows || []).filter((e) => e.report_date === date).map((e) => {
    const t = String(e.symbol || '').toUpperCase(), m = mr?.by?.get(t), sp = spBy.get(t);
    return { t, name: e.name || m?.name || '', cap: fin(e.market_cap) != null ? e.market_cap / 1e6 : fin(m?.cap), when: erWhen(e, date), after: /after|post/i.test(String(e.time || '')), d5: fin(m?.d5), x: fin(m?.x), impl: fin(sp?.implied_move_pct), past: fin(sp?.mean_abs_pct), watched: watchSet.has(t) };
  }).filter((e) => (e.cap != null && e.cap >= 2000) || e.watched)
    .sort((a, b) => (b.after - a.after) || ((b.cap || 0) - (a.cap || 0)));
  return { ev, er };
}
export function nextEarnings(t, cons) {
  const sym = String(t || '').toUpperCase();
  const row = ((cons || {}).rows || []).filter((e) => String(e.symbol || '').toUpperCase() === sym).sort((a, b) => String(a.report_date).localeCompare(String(b.report_date)))[0];
  if (row) return { date: row.report_date, when: String(row.time || '') && !/not|supplied/i.test(row.time) ? (/pre/i.test(row.time) ? 'before the open' : 'after the close') : 'time not given', src: 'earnings calendar' };
  const n = ((cons || {}).next_er || {})[sym];
  if (n?.date) return { date: n.date, when: 'time not given', src: n.src || 'earnings calendar' };
  return null;
}

// ================= DOM =================
const CSS = `
#view-today .sk{--td-gap:12px}
#view-today .td-page{padding:12px 20px 12px}
#view-today .td-head{display:flex;align-items:baseline;gap:4px 16px;margin:0 0 8px;flex-wrap:wrap}
#view-today .td-head h1{margin:0;font:600 22px/1.2 var(--font)}
#view-today .td-read{color:var(--text);font-size:15px}
#view-today .td-meta{color:var(--text-2);font-size:13px;margin-left:auto}
#view-today .td-mkt{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 10px}
#view-today .td-ix{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;padding:7px 12px;background:var(--raised);border-radius:8px}
#view-today .td-ix>*{white-space:nowrap}
#view-today .td-ix .br{flex:0 0 100%;height:0}
#view-today .td-chart .chart-line-sma200{display:none}
#view-today .td-ix b{font-size:15px}.td-ix span{font-size:13.5px}
#view-today .td-ix .k{color:var(--text-2);font-size:12.5px}
#view-today .td-grid{display:grid;grid-template-columns:minmax(0,1.28fr) minmax(0,1fr);gap:14px;min-height:0}
#view-today .td-col{display:flex;flex-direction:column;gap:12px;min-height:0;min-width:0}
#view-today .td-blk{display:flex;flex-direction:column;min-height:0;flex:0 0 auto}
#view-today .td-blk.grow{flex:1 1 0}
#view-today .td-bh{display:flex;align-items:baseline;gap:6px 12px;margin:0 0 6px;flex-wrap:wrap}
#view-today .td-bh h2{margin:0;font:600 16px/1.3 var(--font)}
#view-today .td-bh .n{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:4px;background:var(--raised-2);font:600 12px/1 var(--font);margin-right:2px}
#view-today .td-bh .sub{color:var(--text-2);font-size:13px}
#view-today .td-bh .right{margin-left:auto}
#view-today .td-bh .td-tf{margin-left:auto;align-self:center}
#view-today .td-tw{min-height:0;overflow:auto}
#view-today .td-blk.cap .td-tw{max-height:var(--td-cap,none)}
#view-today .sk .t th,#view-today .sk .t td{padding:4px 8px}
#view-today .sk .t tbody td{font-size:14px}
#view-today .sk .t tr.grp>td{text-align:left;color:var(--text-2);font:600 12.5px/1.2 var(--font);padding:5px 8px 3px}
#view-today .sk .t tr.pick{cursor:pointer}
#view-today .sk .t tr.pick:hover>*{background:var(--raised-2)}
#view-today .sk .t tr.sel>*{background:var(--raised-2)}
#view-today .sk .t tr.ext.sel>*{background:linear-gradient(var(--gold-fill),var(--gold-fill)),var(--raised-2)}
#view-today .sk .t thead th{position:sticky;top:0;z-index:1}
#view-today .td-note{color:var(--text-2);font-size:12.5px;margin:5px 0 0}
#view-today .td-nums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
#view-today .td-empty{color:var(--text-2);font-size:13.5px;padding:6px 2px}
#view-today .td-tin{display:flex;gap:8px;align-items:center}
#view-today .td-tin input{all:unset;width:110px;padding:5px 10px;background:var(--raised);border:1px solid var(--line-strong);border-radius:6px;color:var(--text);font:600 14px/1.2 var(--font);text-transform:uppercase}
#view-today .td-tin input:focus{border-color:var(--gold)}
#view-today .td-tbox{display:grid;grid-template-columns:minmax(220px,.62fr) minmax(0,1.38fr);grid-template-rows:minmax(0,1fr);gap:10px;min-height:0;flex:1 1 0}
#view-today .td-card{min-height:0;overflow:auto;background:var(--raised);border-radius:8px;padding:8px 12px}
#view-today .td-card .big{font:600 16px/1.3 var(--font);margin:0 0 4px}
#view-today .td-card .big small{color:var(--text-2);font:400 13px/1.3 var(--font);margin-left:6px}
#view-today .td-card dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:3px 12px;font-size:13.5px}
#view-today .td-card dt{color:var(--text-2)}
#view-today .td-card dd{margin:0;text-align:right;font-weight:600}
#view-today .td-chart{position:relative;min-height:220px;background:#000;border-radius:8px;overflow:hidden}
#view-today .td-chart .chart-error,#view-today .td-chart .empty-state,#view-today .td-chart .loading-card{color:var(--text-2);padding:14px;font-size:13.5px}
#view-today .td-hl{list-style:none;margin:0;padding:0;overflow:auto;min-height:0;flex:1 1 0}
#view-today .td-hl li{display:grid;grid-template-columns:104px 58px minmax(0,1fr);gap:8px;padding:5px 2px;border-bottom:1px solid var(--line);font-size:13.5px;align-items:baseline;cursor:pointer}
#view-today .td-hl .tm{color:var(--text-2);font-size:12.5px;white-space:nowrap}
#view-today .td-hl .tk{font-weight:600}
#view-today .td-hl .tt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#view-today .td-hl .tt small{color:var(--text-2);margin-left:6px;font-size:12px}
#view-today .td-hl .tt a{color:inherit;text-decoration:none}
#view-today .td-hl .tt a:hover{text-decoration:underline}
@media (max-width:760px){
  #view-today .td-page{padding:10px 10px 30px}
  #view-today .td-meta{margin-left:0}
  #view-today .td-read{font-size:14px}
  #view-today .td-mkt{grid-template-columns:repeat(2,minmax(0,1fr))}
  #view-today .td-ix{flex-wrap:wrap;white-space:normal}
  #view-today .td-grid,#view-today .td-col{display:block;height:auto !important}
  #view-today .td-blk{margin:0 0 16px}
  #view-today .td-tw{overflow-x:auto;overflow-y:visible;max-height:none !important}
  #view-today .td-tbox{display:block}
  #view-today .td-tbox,#view-today .td-blk,#view-today .td-blk.grow,#view-today .td-hl{flex:none}
  #view-today .td-card{margin:0 0 8px;overflow:visible}
  #view-today .td-chart{height:320px}
  #view-today .td-nums{grid-template-columns:repeat(2,minmax(0,1fr))}
  #view-today .td-hl{overflow:visible}
  #view-today .td-hl li{grid-template-columns:86px 52px minmax(0,1fr)}
  #view-today .td-hl .tt{white-space:normal}
  #view-today .sk .t .opt{display:none}
  #view-today .sk .t th,#view-today .sk .t td{padding:6px 5px}
}
`;

if (hasDom) {
  const $ = (id) => document.getElementById(id);
  const S = {
    loaded: false, cap: 'ALL', sel: null, mr: null, cons: null, econ: null, spreads: null, errors: [],
    market: {}, marketAt: 0, loadingMarket: false, live: new Map(), news: [], das: undefined, at: 0, overlay: false,
    watch: { above: [], below: [], pool: 0 }, chartFor: null, chartAt: 0, chartTfDrawn: null, mounted: false, dayBars: { day: null, map: new Map(), at: new Map(), pending: new Set() }, feedsP: null,
  };
  try { const c = window.localStorage.getItem(CAP_STORE); if (CAPS.some(([k]) => k === c)) S.cap = c; } catch { /* in-session choice still works */ }

  const fetchJson = async (path) => { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${path} ${r.status}`); return r.json(); };
  const radar = () => (typeof window.radarToday === 'function' ? window.radarToday() : null);

  function syncFromBoard() {
    const b = radar();
    if (!b) return;
    S.live = new Map((b.rows || []).filter((r) => r && r.ticker && fin(r.price) != null).map((r) => [String(r.ticker).toUpperCase(), r]));
    S.news = Array.isArray(b.news) ? b.news : [];
    S.das = b.das === undefined ? S.das : b.das;
    S.at = b.at || S.at;
    S.snapSession = b.session || null; S.snapAt = b.asOf || null;
  }

  async function loadFeeds() {
    const jobs = [['mr', './data/mrmap.json', (j) => decodeMr(j)], ['cons', './data/earnings-consensus.json'], ['econ', './data/econ-calendar.json'], ['spreads', './data/spreads.json']];
    await Promise.all(jobs.map(async ([key, path, fn]) => {
      try { const j = await fetchJson(path); S[key] = fn ? fn(j) : j; } catch (e) { S.errors.push(`${path.replace('./data/', '')}: ${e.message}`); }
    }));
  }

  async function loadMarket() {
    if (S.loadingMarket || typeof window.radarFetchBars !== 'function' || !panelShown($('view-today'))) return;
    S.loadingMarket = true;
    try {
      const clock = marketSessionClock();
      if (!clock) return;
      const out = {};
      S.dCache = S.dCache?.day === clock.sessionDate ? S.dCache : { day: clock.sessionDate, bars: {} };   // D bars once per session
      await Promise.all(MARKET_ETFS.map(async (t) => {
        try {
          const dp = S.dCache.bars[t] || (S.dCache.bars[t] = window.radarFetchBars(t, 'D'));
          const [d, m] = await Promise.all([dp.catch((e) => { delete S.dCache.bars[t]; throw e; }), window.radarFetchBars(t, '2m')]);
          out[t] = marketLine(normalizeBars(d), normalizeBars(m), clock.sessionDate, !!clock.completed);
        } catch { out[t] = null; }
      }));
      S.market = out; S.marketAt = Date.now();
    } finally { S.loadingMarket = false; paintMarket(); paintHead(); }
  }

  const clockNow = () => marketSessionClock();
  const watchedTickers = () => [...S.watch.above, ...S.watch.below].map((o) => o.t);

  // Today's daily bar per name (Round 3): for the 10 listed names and the card ticker only, fetched only while the panel
  // is shown. After the close it is kept for the session; intraday it is refetched at most every 2 minutes (the bar grows).
  function dayBarsFor() {
    const clock = clockNow(), D = S.dayBars;
    if (clock && D.day !== clock.sessionDate) { D.day = clock.sessionDate; D.map = new Map(); D.at = new Map(); D.pending = new Set(); }
    return D;
  }
  function ensureDayBars(tickers) {
    const clock = clockNow(); if (!clock || typeof window.radarFetchBars !== 'function' || !panelShown($('view-today'))) return;
    const D = dayBarsFor(), day = D.day;
    for (const t of new Set(tickers)) {
      if (!t || D.pending.has(t)) continue;
      const at = D.at.get(t);
      if (at && (clock.completed ? D.map.has(t) : Date.now() - at < 120000)) continue;
      D.pending.add(t);
      window.radarFetchBars(t, 'D').then((raw) => {
        if (D.day !== day) return;
        const b = sessionBar(normalizeBars(raw), day);
        if (b) D.map.set(t, b);
        D.at.set(t, Date.now());
      }).catch(() => { /* no bar: the row stays an estimate with no gold */ }).finally(() => { D.pending.delete(t); scheduleBarPaint(); });
    }
  }
  let barPaintT = null;
  function scheduleBarPaint() {
    clearTimeout(barPaintT);
    barPaintT = setTimeout(() => { computeWatch(); paintHead(); paintWatch(); paintCard(); }, 150);
  }

  function computeWatch() {
    const clock = clockNow();
    S.overlay = !!(S.mr && clock && useLive(S.mr.asof, clock.sessionDate, S.snapSession));
    S.watch = S.mr ? pickWatching(S.mr, S.live, S.overlay, S.cap, PER_SIDE, S.overlay ? dayBarsFor().map : null) : { above: [], below: [], pool: 0 };
  }

  // ----- paint: header + market line -----
  function paintMarket() {
    const el = $('tdMkt'); if (!el) return;
    el.innerHTML = MARKET_ETFS.map((t) => {
      const o = S.market[t];
      if (!o) return `<div class="td-ix"><b>${t}</b><span class="t2">${S.marketAt ? 'n/a' : 'loading'}</span></div>`;
      return `<div class="td-ix"><b>${t}</b><span>${px(o.p)}</span><span class="${ud(o.chg)}">${pct(o.chg)}</span><i class="br"></i>` +
        `<span class="k">8 EMA</span><span class="${ud(o.x8)}">${xa(o.x8)} ATR</span>` +
        `<span class="k">VWAP</span><span class="${ud(o.vwp)}">${pct(o.vwp)}</span><span class="k">RSI</span><span>${o.rsi == null ? 'n/a' : o.rsi.toFixed(1) + ' pts'}</span></div>`;
    }).join('');
    layout();
  }
  function paintHead() {
    const clock = clockNow(); const all = [...S.watch.above, ...S.watch.below];
    const n2 = all.filter((o) => Math.abs(o.x8) >= 2).length, nExt = all.filter((o) => o.ext).length;
    const days = sessionDays(clock);
    const aft = days[0] ? scheduleFor(days[0], S.cons, S.econ, S.spreads, S.mr, []).er.filter((e) => e.after).slice(0, 3).map((e) => e.t) : [];
    const bits = [];
    if (all.length) bits.push(`${n2} of the ${all.length} listed names are 2× ATR or more from the 8 EMA, ${nExt} at a 2-yr extreme`);
    if (aft.length) bits.push(`${aft.join(', ')} report after the close`);
    const rd = $('tdRead'); if (rd) rd.textContent = bits.join(' · ');
    const m = $('tdMeta');
    if (m) m.textContent = [S.overlay ? `${clock?.completed ? 'closing' : 'live'} prices ${mtClock(S.snapAt ? Date.parse(S.snapAt) || S.at : S.at)}` : (S.mr ? `prices: feed close ${fmtDay(S.mr.asof)} (today's live prints not used yet)` : 'waiting for prices'), S.mr ? `2-yr percentiles ${S.mr.asofLabel || S.mr.asof}` : '', S.cons?.asof_mt ? `calendars ${S.cons.asof_mt}` : ''].filter(Boolean).join(' · ');
  }

  // ----- block 1: Watching -----
  function wrow(o) {
    const w = Math.min(100, Math.abs(o.x8) / 3.5 * 100);
    const nm = esc(String(o.name || '').replace(/\s*\(.*$/, '').replace(/,? (Inc|Corp|Corporation|Co|Holdings?|Ltd|plc|Group)\b.*$/i, ''));
    const news = freshNews(S.news, [o.t]).length ? '<span class="chip g">headline</span>' : '<span class="t2">—</span>';
    return `<tr class="pick ${o.ext ? 'ext' : ''} ${o.t === S.sel ? 'sel' : ''}" data-t="${o.t}" data-exact="${o.exact ? 1 : 0}" tabindex="-1" title="${nm}${o.exact ? '' : ' · × ATR is an estimate until today’s daily bar arrives (no gold until then)'}"><th>${o.t}<span class="chip">${BK_LABEL[o.bkt] || ''}</span></th>` +
      `<td>${px(o.p)}</td><td class="${ud(o.chg)}">${pct(o.chg)}</td>` +
      `<td><span class="db ${ud(o.x8)}"><span class="${ud(o.x8)}">${xa(o.x8)}</span><i style="width:${w.toFixed(0)}%"></i></span></td>` +
      `<td class="opt ${ud(o.e8p)}">${pct(o.e8p)}</td><td class="opt">${pctlText(o)}</td><td class="l">${news}</td></tr>`;
  }
  function paintWatch() {
    const wt = $('tdWt'); if (!wt) return;
    const sub = $('tdB1sub');
    const ck = clockNow(), feedCurrent = !!(S.mr?.asof && ck && S.mr.asof >= ck.sessionDate);
    const stale = S.overlay ? '' : feedCurrent ? ' · close-based (the feed is current)' : ` · close-based on the ${fmtDay(S.mr?.asof)} feed close (today's live prices not available yet)`;
    if (sub) sub.textContent = S.mr ? `names furthest from their 8 EMA now, ${S.watch.pool.toLocaleString('en-US')} liquid names ($1 price, $5M a day or more)${stale}` : 'loading the stretch feed';
    $('tdCap').innerHTML = CAPS.map(([k, n]) => `<button type="button" data-cap="${k}" class="${k === S.cap ? 'on' : ''}">${n}</button>`).join('');
    if (!S.mr) { wt.innerHTML = `<tbody><tr><td class="td-empty">${S.errors.some((e) => e.startsWith('mrmap')) ? 'The stretch feed did not load.' : 'Loading…'}</td></tr></tbody>`; return; }
    if (S.overlay && !S.live.size) { wt.innerHTML = '<tbody><tr><td class="td-empty">Waiting for the board’s live prices.</td></tr></tbody>'; return; }
    const head = `<thead><tr><th class="l">Name</th><th>Last</th><th>Day</th><th title="(price − EMA 8 of daily closes) ÷ ATR 14">8 EMA × ATR</th><th class="opt">8 EMA %</th><th class="opt" title="2-yr percentile of the name’s own daily × ATR, as of the feed close">2-yr pctl (${S.mr.asof ? fmtDay(S.mr.asof) : 'feed'} close)</th><th class="l">News 24 h</th></tr></thead>`;
    const grp = (t) => `<tr class="grp"><td colspan="7">${t}</td></tr>`;
    wt.innerHTML = head + '<tbody>' + grp('Furthest above the 8 EMA') + (S.watch.above.map(wrow).join('') || '<tr><td class="td-empty" colspan="7">None in this cap range.</td></tr>') +
      grp('Furthest below the 8 EMA') + (S.watch.below.map(wrow).join('') || '<tr><td class="td-empty" colspan="7">None in this cap range.</td></tr>') + '</tbody>';
    const note = $('tdB1note');
    if (note) note.textContent = 'Gold row = today’s × ATR is at or past the name’s own 2-year high or low reading. Click a row to open it in the ticker box.';
  }

  // ----- block 2: Scheduled -----
  function paintSched() {
    const st = $('tdSt'); if (!st) return;
    const clock = clockNow(), days = sessionDays(clock);
    const sub = $('tdB2sub');
    if (sub) sub.textContent = `${days.map((d, i) => `${i === 0 && !clock.closedDay ? 'today' : 'next session'} ${fmtDay(d)}`).join(' and ')} · earnings $2B+ caps and your listed names`;
    if (!S.loaded) { st.innerHTML = '<tbody><tr><td class="td-empty">Loading…</td></tr></tbody>'; return; }
    if (!S.cons && !S.econ) { st.innerHTML = '<tbody><tr><td class="td-empty">The calendar feeds did not load.</td></tr></tbody>'; return; }
    const watch = watchedTickers();
    let h = '<thead><tr><th class="l">When</th><th class="l">Event</th><th title="5 sessions to the feed close">5-day %</th><th class="opt" title="feed close">8 EMA × ATR</th><th class="opt" title="front-week straddle">Implied %</th><th class="opt" title="mean absolute move after past reports">Past ER %</th></tr></thead><tbody>';
    for (const d of days) {
      const { ev, er } = scheduleFor(d, S.cons, S.econ, S.spreads, S.mr, watch);
      h += `<tr class="grp"><td colspan="6">${d === clock.date && !clock.closedDay ? 'Today · ' : ''}${fmtDay(d)}</td></tr>`;
      if (!ev.length) h += '<tr><td class="l t2">—</td><td class="l t2" colspan="5">No major agency release scheduled</td></tr>';
      for (const e of ev) h += `<tr><td class="l">${esc(e.event_time_mt || '')}</td><th colspan="5">${esc(String(e.event).replace('Unemployment Insurance Weekly Claims (jobless claims)', 'Jobless claims (weekly)'))} <span class="t2" style="font-weight:400">${esc(String(e.source || '').replace(/ \(.*\)/, ''))}${e.previous ? ' · previous ' + esc(e.previous) : ''}</span></th></tr>`;
      const shown = er.slice(0, 6);
      for (const e of shown) h += `<tr class="pick ${watch.includes(e.t) ? 'sel' : ''}" data-t="${e.t}" tabindex="-1" title="${esc(e.name)}"><td class="l">${e.when}</td><th>${e.t}<span class="chip">${capf(e.cap)}</span></th><td class="${ud(e.d5)}">${pct(e.d5)}</td><td class="opt ${ud(e.x)}">${xa(e.x)}</td><td class="opt">${e.impl == null ? '<span class="t2">no chain</span>' : e.impl.toFixed(2) + '%'}</td><td class="opt">${e.past == null ? '<span class="t2">n/a</span>' : e.past.toFixed(2) + '%'}</td></tr>`;
      if (er.length > shown.length) h += `<tr><td class="l t2" colspan="6">+${er.length - shown.length} more reports that day${Array.isArray(globalThis.RADAR_VISIBLE_TABS) && !globalThis.RADAR_VISIBLE_TABS.includes('spreads') ? '' : ' (ER moves tab)'}</td></tr>`;
      if (!er.length) h += '<tr><td class="l t2">—</td><td class="l t2" colspan="5">No reports from $2B+ caps or your listed names</td></tr>';
    }
    st.innerHTML = h + '</tbody>';
  }

  // ----- block 3: My numbers -----
  function paintNums() {
    const el = $('tdNums'); if (!el) return;
    const d = S.das, sub = $('tdB3sub');
    const tile = (k, v, s) => `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
    if (!d || !Array.isArray(d.tickers)) {
      if (sub) sub.textContent = 'today from the DAS log on this PC';
      el.innerHTML = tile('Fills today', 'n/a', 'DAS bridge not reachable (this PC only)') + tile('Symbols traded', 'n/a', '') + tile('Names not flat', 'n/a', '');
      return;
    }
    if (d.log_date && d.log_date !== etDate(Date.now()) && d.test_mode !== true) {   // same guard as the board's DAS tags
      if (sub) sub.textContent = 'today from the DAS log on this PC';
      el.innerHTML = tile('Fills today', 'none yet', `no fills yet today (last log ${fmtDay(d.log_date)})`) + tile('Symbols traded', 'none yet', '') + tile('Names not flat', 'n/a', '');
      return;
    }
    const fills = d.tickers.reduce((s, x) => s + (fin(x.fills) || 0), 0);
    const open = d.tickers.filter((x) => fin(x.net_shares) && Number(x.net_shares) !== 0).length;
    if (sub) sub.textContent = `today from the DAS log${d.log_date ? ' (' + fmtDay(d.log_date) + ')' : ''}`;
    el.innerHTML = tile('Fills today', `${fills} fills`, 'trade count arrives with tonight’s journal sync') + tile('Symbols traded', `${d.tickers.length} symbols`, d.tickers.slice(0, 6).map((x) => esc(x.ticker)).join(' · ') || '—') + tile('Names not flat', `${open} names`, 'net shares not zero in the DAS log');
  }

  // ----- block 5: why it's moving -----
  function paintNews() {
    const el = $('tdHl'); if (!el) return;
    const tickers = [...watchedTickers(), ...(S.sel ? [S.sel] : [])];
    const items = freshNews(S.news, tickers);
    if (!items.length) { el.innerHTML = '<li class="td-empty" style="display:block;cursor:default;border:0">No headline in the board\'s news feed for these names in the last 24 hours</li>'; return; }
    const todayLbl = mtDay(Date.now());
    el.innerHTML = items.map((n) => {
      const day = mtDay(n.at), when = (day === todayLbl ? '' : day.replace(/^\w+ /, '') + ' ') + mtClock(n.at);
      const title = n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>` : esc(n.title);
      return `<li data-t="${esc(n.t)}" tabindex="-1"><span class="tm">${esc(when)}</span><span class="tk">${esc(n.t)}</span><span class="tt" title="${esc(n.title)}">${title}${n.pub ? `<small>${esc(n.pub)}</small>` : ''}</span></li>`;
    }).join('');
  }

  // ----- block 4: ticker box -----
  function cardRows(t) {
    const clock = clockNow(), bar = S.overlay ? dayBarsFor().map.get(t) || null : null;
    const r = S.mr?.by.get(t), live = S.live.get(t);
    let q = r ? liveReading(r, live, S.overlay, bar) : null;
    let price = q ? q.p : fin(live?.price), chg = q ? q.chg : fin(live?.change_pct), lbl = '';
    if (q?.badPrint) {   // live price vs change % disagree: today's daily bar or n/a, never the feed's prior day
      const f = cardPriceFromBar(bar, !!clock?.completed);
      price = f.price; chg = f.chg; lbl = f.label;
      q = f.price == null ? q : liveReading(r, { price: f.price, change_pct: f.chg }, S.overlay, bar);
    } else if (q && !q.live) lbl = `${fmtDay(S.mr.asof)} close`;
    const ext = !!(q && q.x8 != null && q.exact && isExtreme(r, q.x8));
    const rows = [];
    const add = (k, v, cls = '') => rows.push(`<dt>${k}</dt><dd class="${cls}">${v}</dd>`);
    const tag = lbl ? ` <small>(${esc(lbl)})</small>` : '';
    add('Last', price == null ? (q?.badPrint ? esc(lbl) : 'n/a') : px(price) + tag); add('Day', chg == null && q?.badPrint ? esc(lbl) : pct(chg) + (chg != null ? tag : ''), ud(chg));
    if (r) {
      add('8 EMA × ATR', xa(q.x8) + (q.x8 != null && !q.exact ? ' <small>(estimate)</small>' : ''), ud(q.x8)); add('vs 8 EMA', pct(q.e8p), ud(q.e8p));
      add('2-yr range × ATR', `${xa(r.lo)} to ${xa(r.hi)}`); add('2-yr percentile', pctlText({ ...r, x8: q.x8, ext }) + (ext || r.pc == null ? '' : ` (${r.asofShort || fmtDay(S.mr.asof)} close)`));
      add('5-day', pct(r.d5), ud(r.d5)); add('vs VWAP 20', pct(r.vwp), ud(r.vwp));
      add('Market cap', `${capf(r.cap)} · ${BK_LABEL[r.bkt] || ''}`); add('Sector', esc([r.secName, r.indName].filter(Boolean).join(' · ') || 'n/a'));
    }
    const ne = nextEarnings(t, S.cons);
    add('Next earnings', ne ? `${fmtDay(ne.date)} · ${ne.when}` : (S.cons?.next_er_through ? `none through ${fmtDay(S.cons.next_er_through)}` : 'n/a'));
    const sp = ((S.spreads || {}).earnings || []).find((e) => String(e.ticker).toUpperCase() === t);
    if (sp && fin(sp.implied_move_pct) != null) add('Implied ER move', `±${sp.implied_move_pct.toFixed(2)}%`);
    const das = (S.das?.tickers || []).find((x) => String(x.ticker).toUpperCase() === t);
    if (das) add('Your fills today', `${fin(das.fills) ?? 'n/a'} fills · net ${fin(das.net_shares) == null ? 'n/a' : sg(das.net_shares) + Math.abs(das.net_shares) + ' sh'}`);
    add('Headlines 24 h', `${freshNews(S.news, [t], Date.now(), 50).length} headlines`);
    return { r, rows };
  }
  function paintCard() {
    const el = $('tdCard'); if (!el || !S.sel) return;
    const { r, rows } = cardRows(S.sel);
    const nm = esc(String(r?.name || '').replace(/\s*\(.*$/, ''));
    el.innerHTML = `<p class="big">${esc(S.sel)}<small>${nm || (r ? '' : 'not in the 2-yr stretch feed')}</small></p><dl>${rows.join('')}</dl>`;
  }
  async function paintChart(force) {
    const host = $('tdChart'); if (!host || !S.sel) return;
    const panel = $('view-today'); if (!panelShown(panel)) return;
    const tf = chartTf();
    paintTf();
    if (!force && S.chartFor === S.sel && S.chartTfDrawn === tf && Date.now() - S.chartAt < 90000) { redraw(host); return; }
    if (typeof window.radarFetchBars !== 'function') { host.innerHTML = '<div class="empty-state">Chart source not ready.</div>'; return; }
    const t = S.sel;
    if (S.chartFor !== t || S.chartTfDrawn !== tf) host.innerHTML = '<div class="loading-card">Loading chart…</div>';
    try {
      const bars = normalizeBars(await window.radarFetchBars(t, tf));
      if (t !== S.sel || tf !== chartTf()) return; // a newer pick (ticker or timeframe) owns the chart now
      S.chartFor = t; S.chartAt = Date.now(); S.chartTfDrawn = tf;
      attachChart(host, bars, { tf, ticker: t, key: t, fills: [], note: '' });
    } catch (e) { if (t === S.sel && tf === chartTf()) host.innerHTML = `<div class="chart-error">${esc(e?.message || 'Chart unavailable.')}</div>`; }
  }
  // V2.25.4: the chart timeframe is the board's one shared choice (app.js state.chartTf, localStorage radar.v2.chartTimeframe).
  // The market line above keeps reading 2m prices regardless of this switch.
  const TFS = ['2m', '10m', '1h', 'D'];
  function chartTf() { const v = typeof window.radarChartTf === 'function' ? window.radarChartTf() : '2m'; return TFS.includes(v) ? v : '2m'; }
  function paintTf() { const tf = chartTf(); document.querySelectorAll('#view-today [data-td-tf]').forEach((b) => { const on = b.dataset.tdTf === tf; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
  function select(t, { chart = true } = {}) {
    t = String(t || '').trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(t)) return;
    S.sel = t;
    window.radarSetSelected?.(t); // G3 (V2.25.4): a real pick carries to Now when Now opens (the auto first selection does not)
    const inp = $('tdTick'); if (inp && inp.value !== t) inp.value = t;
    paintWatchSel(); paintCard(); paintNews();
    if (S.overlay) ensureDayBars([t]);
    if (chart) paintChart(true);
  }
  function paintWatchSel() { document.querySelectorAll('#tdWt tr[data-t]').forEach((tr) => tr.classList.toggle('sel', tr.dataset.t === S.sel)); }

  function layout() {
    const g = $('tdGrid'), panel = $('view-today'); if (!g || !panelShown(panel)) return;
    if (window.innerWidth < 761) { g.style.height = ''; return; }
    const top = g.getBoundingClientRect().top + window.scrollY;
    const h = Math.max(520, window.innerHeight - (top - window.scrollY) - 14);
    g.style.height = h + 'px';
    const over = document.documentElement.scrollHeight - window.innerHeight;
    if (over > 0) g.style.height = Math.max(420, h - over) + 'px';
    g.style.setProperty('--td-cap', Math.round(h * 0.4) + 'px');
    const c = $('tdChart'); if (c) redraw(c);
  }

  function paintAll() {
    syncFromBoard(); computeWatch();
    if (!S.sel) { const first = S.watch.above[0] || S.watch.below[0]; if (first) S.sel = first.t; }
    paintHead(); paintMarket(); paintWatch(); paintSched(); paintNums(); paintNews(); paintCard();
    const inp = $('tdTick'); if (inp && S.sel && document.activeElement !== inp) inp.value = S.sel;
    layout();
  }

  // Feeds load only once the panel is shown (the phone shell never shows it, so it never downloads them).
  function ensureFeeds() {
    if (S.feedsP || !panelShown($('view-today'))) return S.feedsP;
    S.feedsP = loadFeeds().then(() => { S.loaded = true; paintAll(); });
    return S.feedsP;
  }
  async function refresh({ force = false } = {}) {
    paintAll();
    if (panelShown($('view-today'))) {
      ensureFeeds();
      if (force || Date.now() - S.marketAt > 60000) loadMarket();
      paintChart(false);
      if (S.overlay) ensureDayBars([...watchedTickers(), ...(S.sel ? [S.sel] : [])]);
    }
  }

  function build(root) {
    if (!document.getElementById('todayTabCss')) { const s = document.createElement('style'); s.id = 'todayTabCss'; s.textContent = CSS; document.head.appendChild(s); }
    root.innerHTML = `<div class="sk td-page">
      <div class="td-head"><h1>Watchlist</h1><span class="td-read" id="tdRead"></span><span class="td-meta" id="tdMeta"></span></div>
      <section class="td-mkt" id="tdMkt" aria-label="Market state"></section>
      <div class="td-grid" id="tdGrid">
        <div class="td-col">
          <section class="td-blk cap" id="tdB1"><div class="td-bh"><h2><span class="n">1</span>Watching</h2><span class="sub" id="tdB1sub"></span><span class="right seg" id="tdCap"></span></div>
            <div class="td-tw" data-pane-scroll-off><table class="t" id="tdWt"></table></div><p class="td-note" id="tdB1note"></p></section>
          <section class="td-blk grow" id="tdB4"><div class="td-bh"><h2><span class="n">4</span>Ticker</h2><span class="td-tin"><input id="tdTick" maxlength="10" value="" aria-label="Ticker" placeholder="Symbol" autocomplete="off" spellcheck="false"></span><div class="chart-tabs td-tf" id="tdTf" role="group" aria-label="Chart timeframe"><button type="button" data-td-tf="2m" title="Delayed rail is not execution">2M</button><button type="button" data-td-tf="10m">10M</button><button type="button" data-td-tf="1h">1H</button><button type="button" data-td-tf="D">D</button></div></div>
            <div class="td-tbox"><div class="td-card" id="tdCard"></div><div class="td-chart" id="tdChart" data-interactive-chart></div></div></section>
        </div>
        <div class="td-col">
          <section class="td-blk cap" id="tdB2"><div class="td-bh"><h2><span class="n">2</span>Scheduled</h2><span class="sub" id="tdB2sub"></span></div><div class="td-tw" data-pane-scroll-off><table class="t" id="tdSt"></table></div></section>
          <section class="td-blk" id="tdB3"><div class="td-bh"><h2><span class="n">3</span>My numbers</h2><span class="sub" id="tdB3sub"></span></div><div class="td-nums strip compact" id="tdNums"></div></section>
          <section class="td-blk grow" id="tdB5"><div class="td-bh"><h2><span class="n">5</span>Why it’s moving</h2><span class="sub">fresh headlines on the names above, last 24 hours</span></div><ul class="td-hl" id="tdHl" data-pane-scroll-off></ul></section>
        </div>
      </div></div>`;
    $('tdCap').addEventListener('click', (e) => { const k = e.target.dataset?.cap; if (!k) return; S.cap = k; try { window.localStorage.setItem(CAP_STORE, k); } catch { /* optional */ } computeWatch(); paintWatch(); paintHead(); paintNews(); paintSched(); layout(); if (S.overlay) ensureDayBars(watchedTickers()); });
    root.addEventListener('click', (e) => { const tb = e.target.closest('[data-td-tf]'); if (tb) { if (typeof window.radarSetChartTf === 'function') window.radarSetChartTf(tb.dataset.tdTf); return; } if (e.target.closest('a')) return; const tr = e.target.closest('[data-t]'); if (tr) select(tr.dataset.t); });
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('[data-t]')) select(e.target.dataset.t); });
    $('tdTick').addEventListener('keydown', (e) => { if (e.key === 'Enter') select(e.target.value); e.stopPropagation(); });
    $('tdTick').addEventListener('keyup', (e) => e.stopPropagation());
  }

  async function boot() {
    const root = $('todayRoot'); if (!root || S.mounted) return;
    S.mounted = true; build(root); paintAll();
    document.addEventListener('radar:cycle', () => refresh());
    document.addEventListener('radar:charttf', () => { paintTf(); if (panelShown($('view-today'))) paintChart(true); }); // any switch on the board repaints this chart
    document.addEventListener('radar:view', (e) => { if (e.detail?.view === 'today') { refresh({ force: true }); layout(); } });
    let rt = null; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 120); });
    // First load waits until every module script has run (DOMContentLoaded, or load as a backstop): phone.mjs runs after this
    // module and hides the desktop board, so a load started now would download feeds the phone never shows.
    let started = false;
    const start = async () => {
      if (started) return; started = true;
      await ensureFeeds();
      if (panelShown($('view-today'))) { loadMarket(); paintChart(true); if (S.overlay) ensureDayBars([...watchedTickers(), ...(S.sel ? [S.sel] : [])]); }
    };
    const later = () => setTimeout(start, 0);
    if (document.readyState === 'complete') later(); else { document.addEventListener('DOMContentLoaded', later, { once: true }); window.addEventListener('load', later, { once: true }); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
}
