// tv-chart.mjs: a carbon copy of Austin's TradingView 2-minute chart (reference: his QQQ 2m screenshot, Wed Dec 2 2026,
// Desk\research\chart-ref-2026-12-02\tv-qqq-2m-reference.png, 1784 x 937 px).
// Austin, Dec 2 2026: "For the charts on the dashboard I want an EXACT carbon copy of these TV charts here."
//
// ONE pure function, no DOM, no network, no dependencies: renderTvChart(opts) -> { svg, layout, low, high, ... }.
// Same technology as the board's chart-core.mjs (an SVG string), and chartSvg() below has chart-core's exact
// signature and return shape, so chart-core's attachChart() (pan, zoom, axis drag) can draw with it unchanged.
//
// Deliberate differences from the screenshot (his standing laws): 12-hour MT time labels; "$" on every price and
// "K"/"M" on every volume; scale text lifted to the board's bright grey; no TradingView logo or toolbar icons; no
// negative volume tick; his fills (green up-triangle buy, red down-triangle sell) when a caller passes them.

// ---------- palette: every colour, each sampled from the reference PNG (x, y in reference pixels) ----------
export const TV = Object.freeze({
  bg: '#000000',          // regular-hours price pane, scale and time axis (1000..1100, 700..730)
  prePrice: '#0f0f0f',    // pre-market price pane (300..400, 690..730)
  postPrice: '#090909',   // after-hours AND overnight price pane (1300..1400, 700..730; 5..45, 700..730)
  rthVol: '#0e0e0e',      // regular-hours volume pane (900..1000, 880..915)
  preVol: '#181818',      // pre-market volume pane (300..400, 880..915)
  postVol: '#141414',     // after-hours / overnight volume pane (1300..1400, 880..915)
  up: '#009620',          // hollow up-candle outline + wick, last-price badge, legend values (candle pixels, 3,203 px)
  down: '#ef3948',        // solid down-candle body + wick (candle pixels, 5,338 px)
  volUp: '#46b154',       // volume up bar at VOL_ALPHA: solves #35803f over #0e0e0e AND #388342 over #181818
  volDown: '#da4a4a',     // volume down bar at VOL_ALPHA: solves #9d3838 over #0e0e0e AND #a13c3c over #181818
  ema: '#fa9a20',         // EMA 8 line, peak pixel (anti-aliased line, brightest cluster)
  bb: '#7d1688',          // Bollinger 20,2 upper + lower, peak pixel
  sma200: '#8b1e3f',      // V2.25.0: 200-day average, daily charts only (the board's existing maroon)
  vwap: '#232b6e',        // VWAP, peak pixel (flat after-hours run, 1240..1615, 370..410)
  text: '#bec7cd',        // scale / axis / legend letters. Sampled #b3b5be, lifted to the board's bright grey (no-dim law)
  watermark: '#18191c',   // "QQQ" + company name (780..930, 310..370)
  tag: '#1e2b60',         // High / Low badge navy (1685..1778, 183..203)
  tagText: '#ffffff',     // badge text
  overnight: '#9211a8',   // "Overnight" badge purple (1651..1778, 227..247)
  level: '#00e52a',       // dashed level line + its scale label (y 71; label 1723..1778, 61..81)
  levelText: '#000000',   // text on the level label
  volBox: '#fb9b20',      // "Current / HOD" volume box (1623..1711, 748..795)
  volBoxText: '#000000',  // its text
  pillBg: '#331c36',      // session pill background (0..75, 0..13)
  pillText: '#bd63c6',    // session pill text + moon
  legendBg: '#000000',    // legend backdrop at LEGEND_BG_ALPHA (#070707 over #0f0f0f)
  fillEdge: '#000000',    // his fill markers: thin black edge (board standard, not in the screenshot)
});
// Not colours, but sampled too.
export const VOL_ALPHA = 0.7;          // volume bars (solved from the two backgrounds above)
export const LEGEND_BG_ALPHA = 0.5;    // legend backdrop (#0f0f0f -> #070707)
export const FONT = "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif"; // TradingView's stack
export const FS = Object.freeze({ scale: 13, axis: 13, badge: 13, legend: 12, volBox: 13, wmTicker: 82, wmName: 34 }); // px, from glyph widths
export const LINE_W = Object.freeze({ ema: 1, bb: 1, vwap: 1, sma200: 1.3, level: 1, fillEdge: 0.8 });
export const LEVEL_DASH = '5 6';       // 5 px on, 6 px off (y 71, x 800..830)
export const VOL_PANE = 184 / 921;     // volume pane share of (height - axis): 184 px of 921
export const VOL_ZERO = 128.5 / 184;   // zero line sits 69.8% down the volume pane (0 tick at y 866.5)
export const VOL_MAX_H = 61.5 / 184;   // the day's biggest visible bar reaches 33.4% of the pane above the zero line
export const PRICE_MARGIN = Object.freeze({ top: 71 / 737, bottom: 15 / 737 }); // auto scale margins of the pane
export const RIGHT_OFFSET = 31 / 494;  // empty slots right of the last bar, as a share of the visible bars (31 of 494: 3.282 px slots)
export const BAR_FILL = 0.8;           // candle body width = odd integer nearest 0.8 x slot (3 px at 3.29 px slots)
export const SCALE_W = 61;             // price scale width (1723..1784)
export const SCALE_PAD = 6;            // label inset (TradingView: 10 px; 4 px given back to fit the "$" in 61 px)
export const BADGE_H = 21;             // badge height (183..203)
export const AXIS_H = 26;              // time axis height (the screenshot is cropped at 15 px; the compare case passes 15)

// ---------- small helpers ----------
const fin = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const r2 = (v) => Math.round(v * 100) / 100;
const MINUS = '−';

// Bars: {t|time, o, h, l, c, v} objects or [t, o, h, l, c, v] arrays; t in ms, seconds or ISO. Sorted, bad rows dropped.
export function normalizeBars(raw) {
  const out = [];
  for (const b of raw || []) {
    if (!b) continue;
    const a = Array.isArray(b);
    let t = a ? b[0] : (b.t ?? b.time ?? b.timestamp ?? b.datetime ?? b.date);
    if (typeof t === 'string' && !/^\d+$/.test(t)) t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t}T00:00:00Z` : t);
    t = fin(t); if (t != null && t < 1e12) t *= 1000;
    const o = fin(a ? b[1] : b.o), h = fin(a ? b[2] : b.h), l = fin(a ? b[3] : b.l), c = fin(a ? b[4] : b.c);
    if (t == null || o == null || h == null || l == null || c == null) continue;
    const v = fin(a ? b[5] : (b.v ?? b.volume));
    out.push({ t, o, h, l, c, v: v != null && v >= 0 ? v : null });
  }
  return out.sort((x, y) => x.t - y.t);
}

// ---------- clocks: sessions are classified in ET, everything shown is MT ----------
const fmtCache = new Map();
// V2.25.0: memoized per zone + instant. Pan / zoom redraws ask for the same ~2,400 bar times again and again, and
// Intl.formatToParts is the slow part; a Map hit costs nothing and the picture is identical.
const zoneMemo = new Map();
function zoneParts(tz, ms) {
  let m = zoneMemo.get(tz);
  if (!m) { m = new Map(); zoneMemo.set(tz, m); }
  const hit = m.get(ms); if (hit) return hit;
  let f = fmtCache.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }); fmtCache.set(tz, f); }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const out = { date: `${p.year}-${p.month}-${p.day}`, mo: Number(p.month), d: Number(p.day), hour: Number(p.hour) % 24, min: Number(p.minute), wd: p.weekday };
  if (m.size > 60000) m.clear();
  m.set(ms, out); return out;
}
// ET minute-of-day windows (TradingView US equities with extended + overnight hours). Overridable via opts.sessions.
export const SESSIONS = Object.freeze({ pre: [240, 570], rth: [570, 960], post: [960, 1200] });
// 'overnight' | 'pre' | 'rth' | 'post', plus the ET session date the bar belongs to.
export function sessionOf(ms, sessions = SESSIONS) {
  const p = zoneParts('America/New_York', ms);
  const m = p.hour * 60 + p.min;
  const kind = m >= sessions.rth[0] && m < sessions.rth[1] ? 'rth' : m >= sessions.pre[0] && m < sessions.pre[1] ? 'pre' : m >= sessions.post[0] && m < sessions.post[1] ? 'post' : 'overnight';
  return { kind, date: p.date };
}
export function clock12(hour, min = 0) {
  return `${hour % 12 === 0 ? 12 : hour % 12}${min ? `:${String(min).padStart(2, '0')}` : ''} ${hour < 12 ? 'AM' : 'PM'}`;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------- number formats (every number unit-marked) ----------
export function money(v) {
  const a = Math.abs(v), d = a < 1 ? 4 : 2;
  const s = a >= 1000 ? a.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : a.toFixed(d);
  return `${v < 0 ? MINUS : ''}$${s}`;
}
const signed = (v, s) => `${v > 0 ? '+' : v < 0 ? MINUS : ''}${s}`;
export function volShort(v, digits = 1, space = '') {
  const a = Math.abs(v);
  const [div, u] = a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, ''];
  if (!u) return String(Math.round(v));
  return `${Number((v / div).toFixed(digits))}${space}${u}`;
}
// Approximate advance widths for TradingView's font (Trebuchet MS on Windows), in em.
export function textWidth(s, fs) {
  let w = 0;
  for (const ch of String(s)) {
    if (/[0-9$+−]/.test(ch)) w += 0.585;
    else if ('.,:;'.includes(ch)) w += 0.33;
    else if (ch === ' ') w += 0.3;
    else if ('()-'.includes(ch)) w += 0.37;
    else if (ch === '%') w += 0.72;
    else if (/[A-Z]/.test(ch)) w += 'MW'.includes(ch) ? 0.83 : ch === 'I' ? 0.3 : ch === 'L' ? 0.52 : 'OQ'.includes(ch) ? 0.74 : 0.64;
    else if (/[a-z]/.test(ch)) w += 'ijlt'.includes(ch) ? 0.32 : 'mw'.includes(ch) ? 0.8 : 0.53;
    else w += 0.6;
  }
  return w * fs;
}

// ---------- indicators (on every bar, then sliced to the view) ----------
// EMA 8 on close (seeded with the first close, like Pine's ta.ema); Bollinger 20,2 = SMA 20 +/- 2 population SD;
// VWAP = hlc3 x volume, reset at each ET session date, running through pre-market and after-hours.
export function indicators(bars, tf = '2m', sessions = SESSIONS) {
  const n = bars.length;
  const ema8 = new Array(n).fill(null), upper = new Array(n).fill(null), lower = new Array(n).fill(null), vwap = new Array(n).fill(null);
  const k = 2 / 9; let e = null;
  for (let i = 0; i < n; i++) { e = e == null ? bars[i].c : bars[i].c * k + e * (1 - k); ema8[i] = i >= 7 ? e : null; }
  for (let i = 19; i < n; i++) {
    let s = 0; for (let j = i - 19; j <= i; j++) s += bars[j].c;
    const mu = s / 20; let q = 0; for (let j = i - 19; j <= i; j++) q += (bars[j].c - mu) ** 2;
    const sd = Math.sqrt(q / 20); upper[i] = mu + 2 * sd; lower[i] = mu - 2 * sd;
  }
  if (tf !== 'D') {
    let date = null, pv = 0, vv = 0;
    for (let i = 0; i < n; i++) {
      const d = sessionOf(bars[i].t, sessions).date;
      if (d !== date) { date = d; pv = 0; vv = 0; }
      const v = bars[i].v;
      if (v != null && v > 0) { pv += ((bars[i].h + bars[i].l + bars[i].c) / 3) * v; vv += v; }
      vwap[i] = vv > 0 ? pv / vv : null;
    }
  }
  // 200-bar simple average (the board's 200 MA). Only drawn when tf === 'D'.
  const sma200 = new Array(n).fill(null);
  if (tf === 'D') { let s200 = 0; for (let i = 0; i < n; i++) { s200 += bars[i].c; if (i >= 200) s200 -= bars[i - 200].c; if (i >= 199) sma200[i] = s200 / 200; } }
  return { ema8, upper, lower, vwap, sma200 };
}

// ---------- time axis: index-based (like TradingView), 12-hour MT, day label at each session start ----------
export function timeLabels(bars, step, tf = '2m', { tz = 'America/Denver', sessions = SESSIONS, minGap = 64 } = {}) {
  const out = [];
  if (!bars.length) return out;
  const place = (i, text, major) => {
    const prev = out.at(-1);
    if (prev && (i - prev.index) * step < minGap) { if (major && !prev.major) out.pop(); else return; }
    out.push({ index: i, text, major });
  };
  if (tf === 'D') {
    const every = Math.max(1, Math.ceil(minGap / step)); let pm = null;
    bars.forEach((b, i) => { const d = new Date(b.t); const mo = d.getUTCMonth(); if (pm != null && mo !== pm) place(i, MON[mo], true); else if (i % every === 0) place(i, `${MON[mo]} ${d.getUTCDate()}`, false); pm = mo; });
    return out;
  }
  const barMin = tf === '1h' ? 60 : tf === '10m' ? 10 : 2;
  const every = [30, 60, 120, 180, 240, 360, 720].find((s) => (s / barMin) * step >= minGap) || 1440;
  let prevDate = null;
  bars.forEach((b, i) => {
    const s = sessionOf(b.t, sessions);
    const p = zoneParts(tz, b.t);
    if (prevDate !== null && s.date !== prevDate) { place(i, `${MON[p.mo - 1]} ${p.d}`, true); prevDate = s.date; return; }
    if (prevDate === null) prevDate = s.date;
    const m = p.hour * 60 + p.min;
    if (m % every < barMin) { const rm = m - (m % every); place(i, clock12(Math.floor(rm / 60), rm % 60), false); }
  });
  return out;
}

function niceStep(raw) {
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((q) => q >= raw - 1e-12) || raw;
}

// =====================================================================================================================
// renderTvChart(opts) -> { svg, layout, low, high, count, offset, visible, labels }
// opts: ticker, name, bars, tf ('2m'), prevClose (dashed level), levels [{price|y, color?, label?, dash?, inScale?}],
//   tags [{label, price, color}] (named scale badges, e.g. Overnight), fills [{t, price, side:'B'|'S'}], width, height,
//   tz ('America/Denver'), sessions, view {count, offset, autoScale, low, high}, rightOffset (slots), axisH,
//   now (ms: session pill clock), pct ('vwap' | number | null: % column on the scale), legend, watermark, volBox,
//   indicators (precomputed, aligned to bars).
// =====================================================================================================================
export function renderTvChart(opts = {}) {
  const width = Math.max(240, Math.floor(opts.width || 1784));
  const height = Math.max(160, Math.floor(opts.height || 937));
  const tf = opts.tf || '2m';
  const tz = opts.tz || 'America/Denver';
  const sessions = opts.sessions || SESSIONS;
  const intraday = tf !== 'D';
  const full = Array.isArray(opts.bars) && opts.bars.length && typeof opts.bars[0] === 'object' && !Array.isArray(opts.bars[0]) && Number.isFinite(opts.bars[0].t) ? opts.bars : normalizeBars(opts.bars);
  const compact = height < 260 || width < 520;
  const fsS = compact ? 11 : FS.scale, fsA = compact ? 11 : FS.axis, fsB = compact ? 11 : FS.badge, fsL = compact ? 11 : FS.legend;
  const badgeH = compact ? 17 : BADGE_H;
  const svgOpen = `<svg class="tvc tv2" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="${esc(FONT)}" role="img" aria-label="${esc(opts.ticker || '')} ${esc(tf)} candles">`;
  if (!full.length) return { svg: `${svgOpen}<rect width="${width}" height="${height}" fill="${TV.bg}"/></svg>`, layout: null, count: 0, offset: 0, visible: 0, labels: [] };

  // ----- view window (index-based, newest at the right; negative offset pans into empty future space) -----
  const view = opts.view || {};
  const count = Math.max(Math.min(12, full.length), Math.min(full.length, Math.trunc(view.count || full.length)));
  const minOffset = -Math.round(count * 0.75);
  const offset = Math.max(minOffset, Math.min(full.length - count, Math.trunc(view.offset || 0)));
  const extraRight = offset < 0 ? -offset : 0;
  const end = full.length - Math.max(0, offset), start = Math.max(0, end - Math.max(1, count - extraRight));
  const bars = full.slice(start, end);
  const n = bars.length;
  const ind = opts.indicators || indicators(full, tf, sessions);
  const sl = (a) => (a || []).slice(start, end);
  const ema8 = sl(ind.ema8), upper = sl(ind.upper), lower = sl(ind.lower), vwap = sl(ind.vwap), sma200 = sl(ind.sma200);

  // ----- geometry -----
  const vwapLast = vwap.filter((v) => v != null).at(-1) ?? null;
  const pctRef = opts.pct === 'vwap' ? vwapLast : fin(opts.pct);
  const pctW = pctRef ? (compact ? 40 : 46) : 0;
  const maxPx = Math.max(...bars.map((b) => b.h));
  const scaleW = Math.max(compact ? 52 : SCALE_W, Math.ceil(textWidth(money(maxPx), fsS) * 1.08) + 16) + pctW; // V2.25.0: +8% and 5 px slack, the real font runs wider than the Trebuchet estimate (7-digit prices clipped)
  const axisH = opts.axisH ?? (compact ? 20 : AXIS_H);
  const paneW = width - scaleW;
  const body = height - axisH;                         // price pane + separator + volume pane
  const pH = Math.round((body - 1) * (1 - VOL_PANE));
  const vT = pH + 1, vH = body - vT;
  const baseRight = opts.rightOffset ?? Math.round(count * RIGHT_OFFSET);
  const rightOffset = baseRight + extraRight;
  const step = paneW / (n + rightOffset);
  const bw = Math.max(1, (() => { let w = Math.round(step * BAR_FILL); if (w % 2 === 0) w -= 1; return w; })());
  const xc = (i) => Math.floor(i * step + step / 2);   // wick column (integer pixel)
  const xl = (i) => Math.round(i * step);              // slot left edge

  // ----- price range -----
  const levels = [];
  if (fin(opts.prevClose) != null) levels.push({ price: fin(opts.prevClose), color: TV.level, textColor: TV.levelText, dash: LEVEL_DASH, inScale: true, kind: 'prev' });
  for (const lv of opts.levels || []) {
    const p = fin(lv.price ?? lv.y); if (p == null) continue;
    levels.push({ price: p, color: lv.color || TV.level, textColor: lv.textColor || (lv.color && lv.color !== TV.level ? TV.tagText : TV.levelText), dash: lv.dash === undefined ? LEVEL_DASH : lv.dash, label: lv.label || '', inScale: lv.inScale !== false, kind: 'level' });
  }
  let low = view.low, high = view.high;
  if (view.autoScale !== false || low == null || high == null || !(high > low)) {
    let lo = Math.min(...bars.map((b) => b.l)), hi = Math.max(...bars.map((b) => b.h));
    for (const lv of levels) if (lv.inScale) { lo = Math.min(lo, lv.price); hi = Math.max(hi, lv.price); }
    if (hi === lo) { hi += Math.abs(hi) * 0.005 || 1; lo -= Math.abs(lo) * 0.005 || 1; }
    const span = (hi - lo) / (1 - PRICE_MARGIN.top - PRICE_MARGIN.bottom);
    high = hi + span * PRICE_MARGIN.top; low = lo - span * PRICE_MARGIN.bottom;
  }
  const y = (v) => ((high - v) / (high - low)) * pH;
  const f = (v) => (Math.round(v * 100) / 100).toString();

  let s = `${svgOpen}<rect width="${width}" height="${height}" fill="${TV.bg}"/>`;

  // ----- session shading: gray volume backdrop extends across the full plot width (including empty right space) -----
  const kinds = bars.map((b) => (intraday ? sessionOf(b.t, sessions).kind : 'rth'));
  const paneFill = { pre: [TV.prePrice, TV.preVol], rth: [null, TV.rthVol], post: [TV.postPrice, TV.postVol], overnight: [TV.postPrice, TV.postVol] };
  let shade = `<rect x="0" y="${vT}" width="${paneW}" height="${vH}" fill="${TV.rthVol}"/>`;
  for (let i = 0; i < n;) {
    let j = i; while (j < n && kinds[j] === kinds[i]) j++;
    const [pc, vc] = paneFill[kinds[i]];
    const x0 = xl(i), x1 = j === n ? Math.round(n * step) : xl(j);
    if (pc) shade += `<rect x="${x0}" y="0" width="${x1 - x0}" height="${pH}" fill="${pc}"/>`;
    if (vc !== TV.rthVol) shade += `<rect x="${x0}" y="${vT}" width="${x1 - x0}" height="${vH}" fill="${vc}"/>`;
    i = j;
  }
  s += `<g class="tv2-sessions" shape-rendering="crispEdges">${shade}</g>`;

  // ----- optional squeeze window highlight (subtle vertical shaded band + dashed start/peak lines) -----
  if (view.highlight && view.highlight.fromMs != null && view.highlight.toMs != null) {
    let i0 = -1, i1 = -1;
    for (let i = 0; i < n; i++) {
      if (bars[i].t >= view.highlight.fromMs && i0 < 0) i0 = i;
      if (bars[i].t <= view.highlight.toMs) i1 = i;
    }
    if (i0 >= 0 && i1 >= i0) {
      const hx0 = xl(i0), hx1 = Math.max(hx0 + Math.max(4, step), xl(i1) + Math.round(step));
      const hLbl = view.highlight.label ? `<text x="${Math.min(paneW - 8, hx0 + 6)}" y="16" fill="#c98c32" font-size="11" font-weight="600">${esc(view.highlight.label)}</text>` : '';
      s += `<g class="tv2-highlight"><rect x="${hx0}" y="0" width="${hx1 - hx0}" height="${pH}" fill="rgba(201,140,50,0.09)"/>` +
        `<line x1="${hx0 + 0.5}" y1="0" x2="${hx0 + 0.5}" y2="${body}" stroke="#c98c32" stroke-width="1" stroke-dasharray="4 4" opacity="0.75"/>` +
        `<line x1="${hx1 - 0.5}" y1="0" x2="${hx1 - 0.5}" y2="${body}" stroke="#c98c32" stroke-width="1" stroke-dasharray="4 4" opacity="0.75"/>` +
        `${hLbl}</g>`;
    }
  }

  // ----- watermark (behind everything): ticker, company name under it -----
  if (opts.watermark !== false && opts.ticker) {
    const k = Math.max(0.2, Math.min(1, paneW / 1723, pH / 737));
    const cx = paneW / 2, cy = pH / 2;
    s += `<g class="tv2-wm" fill="${TV.watermark}" text-anchor="middle"><text x="${f(cx)}" y="${f(cy - 0.0 * k)}" font-size="${f(FS.wmTicker * k)}">${esc(opts.ticker)}</text>`;
    if (opts.name && k >= 0.3) s += `<text x="${f(cx)}" y="${f(cy + 49 * k)}" font-size="${f(FS.wmName * k)}">${esc(opts.name)}</text>`;
    s += '</g>';
  }

  // ----- indicator lines (1 px, anti-aliased like TradingView), clipped to the price pane -----
  const clipId = `tv2c${++clipSeq}`;
  const path = (vals) => { let d = '', pen = false; vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${xc(i) + 0.5} ${f(y(v))}`; pen = true; }); return d; };
  let g = '';
  for (const [vals, col, w, cls] of [[upper, TV.bb, LINE_W.bb, 'tv2-bb'], [lower, TV.bb, LINE_W.bb, 'tv2-bb'], [sma200, TV.sma200, LINE_W.sma200, 'tv2-sma200'], [vwap, TV.vwap, LINE_W.vwap, 'tv2-vwap'], [ema8, TV.ema, LINE_W.ema, 'tv2-ema8']]) {
    const d = path(vals); if (d) g += `<path class="${cls}" d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round"/>`;
  }
  // ----- candles: hollow up (outline + wick, no wick through the body), solid down. Pixel-snapped, crisp. -----
  let cg = '';
  const half = (bw - 1) / 2;
  // V2.25.0: past 400 visible bars the candles go into a handful of merged paths (same pixels, ~10 nodes instead of ~10,000),
  // so the longest history view still redraws inside a frame or two. Normal views keep the per-bar rects.
  const dense = n > 400;
  let dUw = '', dDw = '', dUh = '', dUs = '', dDb = '';
  bars.forEach((b, i) => {
    const up = b.c >= b.o, col = up ? TV.up : TV.down, x = xc(i);
    const yh = Math.round(y(b.h)), yl = Math.round(y(b.l));
    let yt = Math.round(y(Math.max(b.o, b.c))), yb = Math.round(y(Math.min(b.o, b.c)));
    if (yb - yt < 1) yb = yt + 1;
    if (dense) {
      const wk = (yt > yh ? `M${x + 0.5} ${yh}V${yt}` : '') + (yl > yb ? `M${x + 0.5} ${yb}V${yl}` : '');
      if (up) dUw += wk; else dDw += wk;
      if (up && bw >= 3 && yb - yt >= 2) dUh += `M${x - half + 0.5} ${yt + 0.5}h${bw - 1}v${yb - yt - 1}h${-(bw - 1)}z`;
      else { const r = `M${x - half} ${yt}h${bw}v${yb - yt}h${-bw}z`; if (up) dUs += r; else dDb += r; }
      return;
    }
    const cls = up ? 'tv2-up' : 'tv2-dn';
    if (yt > yh) cg += `<rect class="${cls} tv2-wick" x="${x}" y="${yh}" width="1" height="${yt - yh}" fill="${col}"/>`;
    if (yl > yb) cg += `<rect class="${cls} tv2-wick" x="${x}" y="${yb}" width="1" height="${yl - yb}" fill="${col}"/>`;
    if (up && bw >= 3 && yb - yt >= 2) cg += `<rect class="tv2-up tv2-body" x="${x - half + 0.5}" y="${yt + 0.5}" width="${bw - 1}" height="${yb - yt - 1}" fill="none" stroke="${col}" stroke-width="1"/>`;
    else cg += `<rect class="${cls} tv2-body" x="${x - half}" y="${yt}" width="${bw}" height="${yb - yt}" fill="${col}"/>`;
  });
  if (dense) {
    cg += `<path class="tv2-up tv2-wick" d="${dUw}" fill="none" stroke="${TV.up}" stroke-width="1"/><path class="tv2-dn tv2-wick" d="${dDw}" fill="none" stroke="${TV.down}" stroke-width="1"/><path class="tv2-up tv2-body" d="${dUh}" fill="none" stroke="${TV.up}" stroke-width="1"/><path class="tv2-up tv2-body" d="${dUs}" fill="${TV.up}"/><path class="tv2-dn tv2-body" d="${dDb}" fill="${TV.down}"/>`;
  }
  // ----- his fills: green up-triangle under a buy, red down-triangle over a sell; fills within 4 px merge -----
  let fg = '';
  const marks = [];
  const z = Math.max(4, Math.min(7, step * 1.4));
  for (const fl of opts.fills || []) {
    let t = fin(fl.t ?? fl.time); if (t == null) continue; if (t < 1e12) t *= 1000;
    let idx = -1; for (let i = 0; i < n; i++) if (bars[i].t <= t) idx = i; else break;
    if (idx < 0 || (full[end] && full[end].t <= t)) continue;
    const buy = String(fl.side || '').toUpperCase().startsWith('B');
    const px = fin(fl.price) ?? (buy ? bars[idx].l : bars[idx].h);
    const mx = xc(idx) + 0.5, my = Math.max(z * 1.6 + 3, Math.min(pH - z * 1.6 - 3, y(px))); // marker stays inside the pane
    if (marks.some((m) => m.buy === buy && Math.abs(m.x - mx) <= 4 && Math.abs(m.y - my) <= 4)) continue;
    marks.push({ x: mx, y: my, buy });
  }
  for (const m of marks) {
    fg += m.buy
      ? `<path class="tv2-fill buy" d="M${f(m.x)} ${f(m.y + 2)}L${f(m.x + z)} ${f(m.y + 2 + z * 1.6)}L${f(m.x - z)} ${f(m.y + 2 + z * 1.6)}Z" fill="${TV.up}" stroke="${TV.fillEdge}" stroke-width="${LINE_W.fillEdge}"/>`
      : `<path class="tv2-fill sell" d="M${f(m.x)} ${f(m.y - 2)}L${f(m.x + z)} ${f(m.y - 2 - z * 1.6)}L${f(m.x - z)} ${f(m.y - 2 - z * 1.6)}Z" fill="${TV.down}" stroke="${TV.fillEdge}" stroke-width="${LINE_W.fillEdge}"/>`;
  }
  // ----- levels: dashed line across the whole pane -----
  let lg = '';
  for (const lv of levels) {
    if (lv.price < low || lv.price > high) continue;
    const ly = Math.round(y(lv.price)) + 0.5;
    lg += `<line class="tv2-level" x1="0" y1="${ly}" x2="${paneW}" y2="${ly}" stroke="${lv.color}" stroke-width="${LINE_W.level}"${lv.dash ? ` stroke-dasharray="${esc(lv.dash)}"` : ''} shape-rendering="crispEdges"/>`;
  }
  s += `<defs><clipPath id="${clipId}"><rect x="0" y="0" width="${paneW}" height="${pH}"/></clipPath></defs><g clip-path="url(#${clipId})">${lg}${g}<g shape-rendering="crispEdges">${cg}</g>${fg}</g>`;

  // ----- Shift + Drag / Shift + Click measure ruler ($ and % move only, neutral clean styling) -----
  if (view.measure && fin(view.measure.p0) != null && fin(view.measure.p1) != null) {
    const m = view.measure;
    const x0 = Math.max(0, Math.min(paneW, m.x0)), x1 = Math.max(0, Math.min(paneW, m.x1));
    const y0 = Math.max(0, Math.min(pH, m.y0)), y1 = Math.max(0, Math.min(pH, m.y1));
    const rx = Math.min(x0, x1), ry = Math.min(y0, y1), rw = Math.abs(x1 - x0), rh = Math.abs(y1 - y0);
    const diff = m.p1 - m.p0;
    const pctDiff = m.p0 !== 0 ? (diff / m.p0) * 100 : 0;
    const decM = Math.max(Math.abs(m.p0), Math.abs(m.p1)) < 1 ? 4 : 2;
    const diffStr = `${diff > 0 ? '+' : diff < 0 ? MINUS : ''}$${Math.abs(diff).toFixed(decM)}`;
    const pctStr = `${pctDiff > 0 ? '+' : pctDiff < 0 ? MINUS : ''}${Math.abs(pctDiff).toFixed(2)}%`;
    const lbl = `${diffStr} (${pctStr})`;
    const fsM = compact ? 11 : 12;
    const lw = Math.ceil(textWidth(lbl, fsM)) + 18, lh = 24;
    const lx = Math.max(4, Math.min(paneW - lw - 4, rx + rw / 2 - lw / 2));
    const belowY = ry + rh + 8;
    const ly = belowY + lh <= pH - 4 ? belowY : Math.max(4, ry - lh - 8);
    const midX = rx + rw / 2, midY = ry + rh / 2;
    const arrowY = y1 >= y0 ? `M${f(midX - 4)} ${f(y1 - 5)}L${f(midX)} ${f(y1)}L${f(midX + 4)} ${f(y1 - 5)}` : `M${f(midX - 4)} ${f(y1 + 5)}L${f(midX)} ${f(y1)}L${f(midX + 4)} ${f(y1 + 5)}`;
    const arrowX = x1 >= x0 ? `M${f(x1 - 5)} ${f(midY - 4)}L${f(x1)} ${f(midY)}L${f(x1 - 5)} ${f(midY + 4)}` : `M${f(x1 + 5)} ${f(midY - 4)}L${f(x1)} ${f(midY)}L${f(x1 + 5)} ${f(midY + 4)}`;
    let mg = `<rect x="${f(rx)}" y="${f(ry)}" width="${f(Math.max(1, rw))}" height="${f(Math.max(1, rh))}" fill="rgba(207,211,216,0.11)" stroke="#7d8590" stroke-width="1"/>`;
    if (rh >= 12) mg += `<line x1="${f(midX)}" y1="${f(y0)}" x2="${f(midX)}" y2="${f(y1)}" stroke="#9aa1a9" stroke-width="1"/><path d="${arrowY}" fill="none" stroke="#9aa1a9" stroke-width="1.2"/>`;
    if (rw >= 12) mg += `<line x1="${f(x0)}" y1="${f(midY)}" x2="${f(x1)}" y2="${f(midY)}" stroke="#9aa1a9" stroke-width="1"/><path d="${arrowX}" fill="none" stroke="#9aa1a9" stroke-width="1.2"/>`;
    mg += `<rect x="${f(lx)}" y="${f(ly)}" width="${lw}" height="${lh}" rx="4" fill="#181c22" stroke="#4b525e" stroke-width="1"/>`;
    mg += `<text x="${f(lx + lw / 2)}" y="${f(ly + 16)}" fill="#ffffff" font-size="${fsM}" font-weight="600" text-anchor="middle">${esc(lbl)}</text>`;
    s += `<g class="tv2-measure" pointer-events="none">${mg}</g>`;
  }

  // ----- volume pane: bars on a zero line 70% down, independently scalable via view.volScale -----
  const yZ = vT + Math.round(vH * VOL_ZERO);
  const vols = bars.map((b) => b.v).filter((v) => v != null);
  const vmax = Math.max(1, ...vols);
  const volScale = fin(view.volScale) && view.volScale > 0 ? view.volScale : 1;
  const pxPerV = ((vH * VOL_MAX_H) / vmax) * volScale;
  const volClipId = `tv2v${++clipSeq}`;
  let vg = '', vgU = '', vgD = '';
  bars.forEach((b, i) => {
    if (b.v == null || b.v <= 0) return;
    const h = Math.max(1, Math.round(b.v * pxPerV));
    if (dense) { const r = `M${xc(i) - half} ${yZ - h}h${bw}v${h}h${-bw}z`; if (b.c >= b.o) vgU += r; else vgD += r; return; }
    vg += `<rect x="${xc(i) - half}" y="${yZ - h}" width="${bw}" height="${h}" fill="${b.c >= b.o ? TV.volUp : TV.volDown}"/>`;
  });
  if (dense) vg = `<path d="${vgU}" fill="${TV.volUp}"/><path d="${vgD}" fill="${TV.volDown}"/>`;
  s += `<defs><clipPath id="${volClipId}"><rect x="0" y="${vT}" width="${paneW}" height="${vH}"/></clipPath></defs><g clip-path="url(#${volClipId})" class="tv2-vol" fill-opacity="${VOL_ALPHA}" shape-rendering="crispEdges">${vg}</g>`;
  s += `<rect class="tv2-sep" x="0" y="${pH}" width="${width}" height="1" fill="${TV.bg}"/>`;

  // ----- price scale: badges first (they win collisions), then round $ ticks -----
  const sx = paneW;                     // scale's left edge
  const boxW = scaleW - pctW - 5;       // price box: 1723..1778 in the reference
  const badges = [];
  const addBadge = (price, fill, textFill, name, cls) => {
    if (price == null || price < low || price > high) return;
    badges.push({ yc: Math.round(y(price)), price, fill, textFill, name, cls });
  };
  const last = bars.at(-1);
  addBadge(last.c, last.c >= last.o ? TV.up : TV.down, TV.tagText, '', 'tv2-last');
  for (const lv of levels) addBadge(lv.price, lv.color, lv.textColor, lv.label, `tv2-lvl-tag ${lv.kind}`);
  for (const tg of opts.tags || []) addBadge(fin(tg.price), tg.color || TV.overnight, TV.tagText, tg.label || '', 'tv2-tag');
  let dayBars = bars;
  if (intraday) { const dd = sessionOf(last.t, sessions).date; dayBars = full.filter((b) => sessionOf(b.t, sessions).date === dd); }
  const hod = Math.max(...dayBars.map((b) => b.h)), lod = Math.min(...dayBars.map((b) => b.l));
  addBadge(hod, TV.tag, TV.tagText, 'High', 'tv2-hl tv2-high');
  addBadge(lod, TV.tag, TV.tagText, 'Low', 'tv2-hl tv2-low');
  // keep badges from overlapping (TradingView stacks them): later badges move away from earlier ones
  const placed = [];
  for (const bd of badges) {
    let yc = Math.max(badgeH / 2, Math.min(pH - badgeH / 2, bd.yc));
    for (let guard = 0; guard < 8; guard++) {
      const hit = placed.find((p) => Math.abs(p.yc - yc) < badgeH);
      if (!hit) break;
      yc = yc >= hit.yc ? hit.yc + badgeH : hit.yc - badgeH;
    }
    bd.yc = yc; placed.push(bd);
  }
  const step$ = niceStep(Math.max(1e-9, (high - low) * (compact ? 34 : 45) / pH));
  const dec = step$ < 0.01 ? 4 : 2;
  let ticks = `<g class="tv2-yaxis" font-size="${fsS}" fill="${TV.text}">`;
  for (let v = Math.ceil(low / step$) * step$; v <= high + 1e-9; v += step$) {
    const vy = y(v);
    if (vy < 7 || vy > pH - 4) continue;
    if (placed.some((p) => Math.abs(p.yc - vy) < badgeH / 2 + 6)) continue;
    const vv = Number(v.toFixed(dec));
    ticks += `<text x="${sx + SCALE_PAD}" y="${f(vy + 4)}">${money(vv)}</text>`;
    if (pctRef) ticks += `<text x="${width - 4}" y="${f(vy + 4)}" text-anchor="end">${signed((vv / pctRef - 1) * 100, `${Math.abs((vv / pctRef - 1) * 100).toFixed(1)}%`)}</text>`;
  }
  ticks += '</g>';
  let bg = '';
  for (const bd of placed) {
    const top = Math.round(bd.yc - badgeH / 2);
    bg += `<g class="${bd.cls}"><rect x="${sx}" y="${top}" width="${boxW}" height="${badgeH}" rx="2" fill="${bd.fill}"/><text x="${sx + SCALE_PAD - 1}" y="${top + badgeH / 2 + 4}" fill="${bd.textFill}" font-size="${fsB}">${money(bd.price)}</text>`;
    if (bd.name) {
      const nw = Math.ceil(textWidth(bd.name, fsB)) + 11;
      bg += `<rect x="${sx - 2 - nw}" y="${top}" width="${nw}" height="${badgeH}" rx="2" fill="${bd.fill}"/><text x="${sx - 2 - nw + 5}" y="${top + badgeH / 2 + 4}" fill="${bd.textFill}" font-size="${fsB}">${esc(bd.name)}</text>`;
    }
    if (pctRef) bg += `<text x="${width - 4}" y="${top + badgeH / 2 + 4}" fill="${TV.text}" font-size="${fsS}" text-anchor="end">${signed((bd.price / pctRef - 1) * 100, `${Math.abs((bd.price / pctRef - 1) * 100).toFixed(1)}%`)}</text>`;
    bg += '</g>';
  }
  s += ticks + bg;

  // ----- volume scale + "Current / HOD" box -----
  let vt = `<g class="tv2-vaxis" font-size="${fsS}" fill="${TV.text}">`;
  const vstep = niceStep(30 / pxPerV);
  for (let v = 0; yZ - v * pxPerV >= vT + 8; v += vstep) vt += `<text x="${sx + SCALE_PAD}" y="${f(yZ - v * pxPerV + 4)}">${v === 0 ? '0' : volShort(v, 1, ' ')}</text>`;
  s += `${vt}</g>`;
  if (opts.volBox !== false && intraday) {
    const hodV = Math.max(0, ...dayBars.map((b) => b.v || 0));
    const l1 = `Current: ${volShort(last.v || 0)}`, l2 = `HOD: ${volShort(hodV)}`;
    const fsV = compact ? 11 : FS.volBox;
    const bwid = Math.ceil(Math.max(textWidth(l1, fsV), textWidth(l2, fsV))) + 14, bh = compact ? 36 : 48;
    if (vH >= bh + 12 && paneW > bwid + 40) {
      const bx = paneW - 12 - bwid, by = vT + (compact ? 6 : 10);
      s += `<g class="tv2-volbox" font-size="${fsV}" fill="${TV.volBoxText}"><rect x="${bx}" y="${by}" width="${bwid}" height="${bh}" fill="${TV.volBox}"/><text x="${bx + 7}" y="${by + (compact ? 14 : 17)}">${l1}</text><text x="${bx + 7}" y="${by + (compact ? 30 : 40)}">${l2}</text></g>`;
    }
  }

  // ----- time axis: 12-hour MT, session-start dates, "MT" under the scale -----
  const labels = timeLabels(bars, step, tf, { tz, sessions, minGap: compact ? 58 : 64 });
  const ay = body + Math.min(axisH - 3, compact ? 15 : 17);
  let ta = `<g class="tv2-xaxis" font-size="${fsA}" fill="${TV.text}" text-anchor="middle">`;
  for (const lb of labels) {
    const x = Math.max(textWidth(lb.text, fsA) / 2 + 2, Math.min(paneW - textWidth(lb.text, fsA) / 2 - 2, xc(lb.index) + 0.5));
    ta += `<text class="tv2-time${lb.major ? ' major' : ''}" x="${f(x)}" y="${ay}">${esc(lb.text)}</text>`;
  }
  if (intraday) ta += `<text class="tv2-tz" x="${width - 6}" y="${ay}" text-anchor="end">MT</text>`;
  s += `${ta}</g>`;

  // ----- legend: session pill, O H L C, change, Vol (values coloured by the last bar) -----
  if (opts.legend !== false) {
    const prev = bars.at(-2) || full[start - 1];
    const ch = prev ? last.c - prev.c : null, chp = prev ? (ch / prev.c) * 100 : null;
    const vcol = last.c >= last.o ? TV.up : TV.down;
    let pill = null;
    if (intraday) {
      const nowMs = fin(opts.now);
      const ref = nowMs ?? last.t;
      const k = sessionOf(ref, sessions).kind;
      const wd = zoneParts('America/New_York', ref).wd;
      pill = (wd === 'Sat' || (wd === 'Sun' && k !== 'overnight')) ? 'Closed' : k === 'overnight' ? 'Overnight' : k === 'pre' ? 'Pre-market' : k === 'post' ? 'Post-market' : null;
    }
    const parts = [];
    const add = (letter, val, color) => parts.push({ letter, val, color });
    // V2.25.4 (G5): show O H L when the full legend (pill + O H L C + change + Vol) fits inside the plot pane, measured with the same
    // textWidth used to place it; replaces the fixed width >= 700 cutoff (the Watchlist chart is 698 px at 1920).
    const legendNeed = (withOHL) => {
      let w = 4;
      if (pill) w += Math.ceil(textWidth(pill, fsL)) + 30 + 8;
      const seg = (letter, val) => { if (letter) w += textWidth(letter, fsL) * 0.9 + (letter === 'Vol' ? 2 : 0); w += textWidth(val, fsL) + 7; };
      if (withOHL) { seg('O', money(last.o)); seg('H', money(last.h)); seg('L', money(last.l)); }
      seg('C', money(last.c));
      if (ch != null) seg('', `${signed(ch, `$${Math.abs(ch).toFixed(2)}`)} (${signed(chp, `${Math.abs(chp).toFixed(2)}%`)})`);
      if (last.v != null && width >= 420) seg('Vol', volShort(last.v, 2, ' '));
      return w;
    };
    const wide = width >= 700 || legendNeed(true) <= paneW - 8;
    if (wide) { add('O', money(last.o), vcol); add('H', money(last.h), vcol); add('L', money(last.l), vcol); }
    add('C', money(last.c), vcol);
    if (ch != null) add('', `${signed(ch, `$${Math.abs(ch).toFixed(2)}`)} (${signed(chp, `${Math.abs(chp).toFixed(2)}%`)})`, vcol);
    if (last.v != null && width >= 420) add('Vol', volShort(last.v, 2, ' '), vcol);
    let x = 4, lgd = '';
    const by = 3, bh = 18, base = by + 13.5;
    if (pill) {
      const pw = Math.ceil(textWidth(pill, fsL)) + 30;
      const moon = pill === 'Pre-market'
        ? `<circle cx="${x + 11}" cy="${by + bh / 2}" r="3.6" fill="${TV.pillText}"/>`
        : `<circle cx="${x + 11}" cy="${by + bh / 2}" r="5" fill="${TV.pillText}"/><circle cx="${x + 13.6}" cy="${by + bh / 2 - 1.6}" r="4.4" fill="${TV.pillBg}"/>`;
      lgd += `<rect x="${x}" y="${by}" width="${pw}" height="${bh}" rx="${bh / 2}" fill="${TV.pillBg}"/>${moon}<text x="${x + 21}" y="${base}" fill="${TV.pillText}">${esc(pill)}</text>`;
      x += pw + 8;
    }
    const x0 = x;
    let tx = '';
    for (const p of parts) {
      if (p.letter) { tx += `<tspan x="${f(x)}" fill="${TV.text}">${esc(p.letter)}</tspan>`; x += textWidth(p.letter, fsL) * 0.9 + (p.letter === 'Vol' ? 2 : 0); }
      tx += `<tspan x="${f(x)}" fill="${p.color}">${esc(p.val)}</tspan>`; x += textWidth(p.val, fsL) + 7;
    }
    lgd = `<rect x="${x0 - 4}" y="${by}" width="${f(x - x0 + 2)}" height="${bh}" fill="${TV.legendBg}" fill-opacity="${LEGEND_BG_ALPHA}"/>${lgd}<text y="${base}">${tx}</text>`;
    s += `<g class="tv2-legend" font-size="${fsL}">${lgd}</g>`;
  }

  s += '</svg>';
  return {
    svg: s,
    layout: { left: 0, right: scaleW, top: 0, bottom: axisH, width, height, plotW: paneW, plotH: pH, volTop: vT, volH: vH, step, bodyW: bw },
    low, high, count, offset, visible: n, labels,
  };
}
let clipSeq = 0;

// chart-core drop-in: same signature and return shape as chart-core.mjs chartSvg(allBars, opts), so attachChart()'s
// draw() can call this instead. Keeps the board's % column (opts.ref, else % from VWAP) unless opts.pct === null.
export function chartSvg(allBars, opts = {}) {
  const levels = (opts.levels || []).map((l) => ({ price: l.y ?? l.price, color: l.color, label: l.label, dash: l.dash ?? null, inScale: false }));
  return renderTvChart({
    bars: allBars, tf: opts.tf || '2m', width: opts.width || 640, height: opts.height || 320, view: opts.view, levels,
    fills: opts.fills, ticker: opts.ticker, name: opts.name, prevClose: opts.prevClose, tags: opts.tags,
    indicators: opts.indicators, pct: opts.pct !== undefined ? opts.pct : (opts.ref ?? 'vwap'), now: opts.now,
    rightOffset: opts.rightOffset, axisH: opts.axisH,
  });
}
