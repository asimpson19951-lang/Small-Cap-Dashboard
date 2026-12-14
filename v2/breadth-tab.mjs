// BREADTH tab (V2.25.7). Loaded lazily by app.js the first time the tab opens.
// Page, top to bottom: index + sector strip, market breadth (charts) beside your 25 groups, fear and greed (the seven
// components + VIX term structure, one chart each), leaders and laggards, then a Deep view that re-uses the old Regime page
// and the Internals tables (render functions imported, not rewritten).
// Data: ./data/breadth-groups.json (new) + internals.json, internals-series.json, breadth-tape.json, regime-2y.json, mrmap.json.
// Display laws: numbers only, every number with its unit, times in 12-hour MT, a missing input says "not measured" (never a
// blank, never a made-up number), no composite score. Charts are inline SVG bars (non-price series are bars, never lines).
import { renderMonitor, renderForward, renderComponents, renderRotation, renderTopFlows, mtWallToIso, CSS as IX_CSS, CSS2 as IX_CSS2 } from './internals-tab.mjs?v=V2.25.7';

const MINUS = '−';
const GRN = '#51c083', RED = '#e17272', GRY = '#bec7cd';
const NM = 'not measured';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const fin = (v) => typeof v === 'number' && Number.isFinite(v);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const arr = (a) => (Array.isArray(a) ? a : []);
const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : null);

// ---------- formatting ----------
const grp = (v, d = 0) => Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/** signed number + unit; zero (after rounding) prints without a sign; missing prints "not measured". */
export function sg(v, d = 2, unit = '%') {
  if (!fin(v)) return NM;
  if (Number(Math.abs(v).toFixed(d)) === 0) return `${(0).toFixed(d)}${unit}`;
  return `${v > 0 ? '+' : MINUS}${grp(v, d)}${unit}`;
}
const plain = (v, d = 1, unit = '%') => (fin(v) ? `${v < 0 ? MINUS : ''}${grp(v, d)}${unit}` : NM);
const cnt = (v) => (fin(v) ? `${v < 0 ? MINUS : ''}${grp(v)}` : NM);
const sgn0 = (v) => (fin(v) ? (v < 0 ? MINUS : v > 0 ? '+' : '') + grp(v) : NM);
export const ud = (v) => (!fin(v) || Number(Math.abs(v).toFixed(2)) === 0 ? '' : v > 0 ? 'up' : 'dn');
const validDay = (s) => typeof s === 'string' && DAY_RE.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));
export function dmd(iso) { if (!validDay(iso)) return NM; const d = new Date(`${iso}T12:00:00Z`); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; }
export function dshort(iso) { if (!validDay(iso)) return NM; const d = new Date(`${iso}T12:00:00Z`); return `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; }
const hm12 = (h, m) => `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
/** "2026-12-13 10:03 PM MT" or "2026-12-11 21:34 MT" -> "Sun Dec 13, 10:03 PM MT"; anything else -> "not measured". */
export function mtLabel(s) {
  if (typeof s !== 'string') return NM;
  let m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2}) ?(AM|PM) MT$/i.exec(s.trim());
  let h24, mi, day;
  if (m) { day = m[1]; mi = +m[3]; h24 = (+m[2] % 12) + (m[4].toUpperCase() === 'PM' ? 12 : 0); }
  else { m = /^(\d{4}-\d{2}-\d{2}) ([01]\d|2[0-3]):([0-5]\d) MT$/.exec(s.trim()); if (!m) return NM; day = m[1]; h24 = +m[2]; mi = +m[3]; }
  if (!validDay(day)) return NM;
  return `${dshort(day)}, ${hm12(h24, mi)} MT`;
}
/** ISO instant for a stamp the status chip can read (24-hour wall clock). '' when it cannot be placed. */
function stampIso(s) {
  if (typeof s !== 'string') return '';
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2}) ?(AM|PM) MT$/i.exec(s.trim());
  if (m) return mtWallToIso(`${m[1]} ${String((+m[2] % 12) + (m[4].toUpperCase() === 'PM' ? 12 : 0)).padStart(2, '0')}:${m[3]} MT`);
  return mtWallToIso(s.trim());
}
export function gname(g) {
  return String(g ?? '').split(/\s+/).filter(Boolean).map((w) => (w === 'AI' || w === 'EV' ? w : w === 'AND' ? 'and' : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
}
const isExt = (p) => fin(p) && (p <= 5 || p >= 95);
export function pcsk(p) {
  if (!fin(p)) return '<span class="nm">2-yr: not measured</span>';
  return `<span class="fl">2-yr</span><span class="pc${isExt(p) ? ' ext' : ''}"><span class="trk"><i style="left:${Math.max(0, Math.min(100, p)).toFixed(1)}%"></i></span><b>${p.toFixed(1)}%</b></span>`;
}

// ---------- series helpers ----------
const lastN = (a, n = 60) => a.slice(Math.max(0, a.length - n));
function dayMinus(iso, days) { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - days); return d.toISOString().slice(0, 10); }
/** value one week (7 calendar days) before the latest date: the last point on or before that day. */
export function weekAgo(points, key = 'value') {
  const pts = arr(points).filter((p) => p && validDay(p.date) && fin(p[key]));
  if (!pts.length) return null;
  const cut = dayMinus(pts[pts.length - 1].date, 7);
  const hit = [...pts].reverse().find((p) => p.date <= cut);
  return hit ? hit[key] : null;
}
function tri(now, wk, f, lab = 'vs 1 wk') {
  if (!fin(now) || !fin(wk)) return `${lab} ${NM}`;
  const d = now - wk;
  return `${lab} <b class="${ud(d)}">${d > 0 ? '▲' : d < 0 ? '▼' : '■'} ${f(Math.abs(d))}</b>`;
}

// ---------- bar chart (SVG bars, HTML labels so text never scales) ----------
/** vals: numbers; dates: ISO strings (same length) or []; opts: ref (reference line), down (mirrored series), colors, fmt, h. */
export function bchart(vals, dates, { ref = null, down = null, colors = null, fmt = (v) => String(Math.round(v)), h = 70, title = '' } = {}) {
  const v = arr(vals).filter(fin);
  if (v.length < 2) return `<div class="cplot empty" style="--h:${h}px"><span>${NM}</span></div>`;
  const n = v.length;
  const dn = Array.isArray(down) && down.length === n ? down : null;
  let lo, hi, r;
  if (dn) { const mx = Math.max(...v, ...dn.filter(fin)) || 1; lo = -mx * 1.04; hi = mx * 1.04; r = 0; }
  else { r = ref == null ? 0 : ref; lo = Math.min(...v, r); hi = Math.max(...v, r); const pad = (hi - lo) * 0.05 || 1; lo -= pad; hi += pad; }
  const Y = (q) => ((hi - q) / (hi - lo)) * 100;
  const dd = arr(dates);
  let s = '';
  v.forEach((q, i) => {
    const x = (i + 0.15).toFixed(2);
    const when = dd.length === n ? dmd(dd[i]) : `session ${i + 1}`;
    const tt = `<title>${esc(when)}: ${esc(fmt(q))}${dn ? ` up / ${esc(fmt(dn[i]))} down` : ''}</title>`;
    if (dn) {
      s += `<rect x="${x}" y="${Y(q).toFixed(2)}" width=".7" height="${Math.max(0.5, Y(0) - Y(q)).toFixed(2)}" fill="${GRN}">${tt}</rect>`;
      s += `<rect x="${x}" y="${Y(0).toFixed(2)}" width=".7" height="${Math.max(0.5, Y(-dn[i]) - Y(0)).toFixed(2)}" fill="${RED}">${tt}</rect>`;
    } else {
      const col = colors ? colors[i] : q > r ? GRN : q < r ? RED : GRY;
      const y0 = Y(r), y1 = Y(q);
      s += `<rect x="${x}" y="${Math.min(y0, y1).toFixed(2)}" width=".7" height="${Math.max(0.6, Math.abs(y1 - y0)).toFixed(2)}" fill="${col}">${tt}</rect>`;
    }
  });
  s += `<line x1="0" x2="${n}" y1="${Y(r).toFixed(2)}" y2="${Y(r).toFixed(2)}" stroke="#e4b76e" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`;
  const svg = `<svg viewBox="0 0 ${n} 100" preserveAspectRatio="none" role="img" aria-label="${esc(title)}">${s}</svg>`;
  let labs;
  if (dn) { const mx = Math.max(...v, ...dn) || 1; labs = [[Y(mx), `${fmt(mx)} up`, ''], [Y(0), '0', 'ref'], [Y(-mx), `${fmt(mx)} dn`, '']]; }
  else {
    labs = [[Y(r), fmt(r), 'ref']];
    for (const q of [Math.max(...v), Math.min(...v)]) if (Math.abs(Y(q) - Y(r)) > 16) labs.push([Y(q), fmt(q), '']);
  }
  const yl = labs.map(([p, t, c]) => `<span class="yl ${c}" style="top:${Math.min(100, Math.max(0, p)).toFixed(1)}%">${esc(t)}</span>`).join('');
  const xs = dd.length === n ? `<div class="cx"><span>${esc(dmd(dd[0]))}</span><span>${esc(dmd(dd[Math.floor(n / 2)]))}</span><span>${esc(dmd(dd[n - 1]))}</span></div>` : `<div class="cx"><span>${n - 1} sessions ago</span><span></span><span>latest</span></div>`;
  return `<div class="cplot" style="--h:${h}px"><div class="cbars">${svg}</div><div class="cy">${yl}</div></div>${xs}`;
}

/** footer: a fixed set of rows, one item per row, never wrapped: 2-yr percentile, change vs 1 week, range, [note], as-of.
 *  note: null = no note row; a string (even '') = the note row is present so every card in the grid has the same height. */
function foot({ pc = null, rng = '', chg = '', note = null, ao = '', aoBehind = false }) {
  const row = (h, c = '') => `<div class="fr${c ? ` ${c}` : ''}">${h}</div>`;
  const a = ao ? row(`as of ${esc(dshort(ao))}${aoBehind ? ' · behind session' : ''}`, `ao${aoBehind ? ' behind' : ''}`) : row(`as of ${NM}`, 'ao behind');
  return `<div class="cf">${row(pcsk(pc))}${row(chg || `vs 1 wk ${NM}`)}${row(rng || `range ${NM}`)}${note === null ? '' : row(note || '&nbsp;', 'nt')}${a}</div>`;
}
function card({ title, what, value, plot, ft, pc = null, cls = '', tag = '' }) {
  return `<div class="cc${isExt(pc) ? ' ext' : ''}${cls ? ` ${cls}` : ''}"><div class="ch"><h3>${title}</h3><span class="cv">${value}</span></div><p class="cm">${tag}${what}</p>${plot}${ft}</div>`;
}
/** a card whose input is missing: says so, with the reason. */
function missingCard(title, what, reason, cls = '') {
  return `<div class="cc nmcard${cls ? ` ${cls}` : ''}"><div class="ch"><h3>${title}</h3><span class="cv nm">${NM}</span></div><p class="cm">${what}</p><div class="cplot empty" style="--h:${cls === 'hero' ? 176 : 70}px"><span>${esc(reason)}</span></div><div class="cf"><div class="fr"><span class="nm">2-yr: ${NM}</span></div><div class="fr">vs 1 wk ${NM}</div><div class="fr">range ${NM}</div><div class="fr ao behind">as of ${NM}</div></div></div>`;
}
const safe = (title, what, cls, fn) => { try { return fn(); } catch (e) { return missingCard(title, what, 'could not draw this card', cls); } };

// ---------- the page ----------
const p1 = (v) => `${v.toFixed(1)}%`;
const p0 = (v) => `${v.toFixed(0)}%`;
const dir = (v, ref) => (v > ref ? 'up' : v < ref ? 'dn' : '');

function breadthCards(D) {
  const bg = obj(D.bg), inz = obj(D.internals), ser = obj(D.series), mm = obj(ser?.market_monitor);
  const rows = arr(bg?.breadth);
  const asof = bg?.as_of || null;
  const behind = (ao) => !!(ao && asof && ao < asof);
  const cards = {};
  const series = (key, nKey) => {
    const pts = rows.filter((r) => fin(r[key]));
    return lastN(pts, 60).map((r) => ({ date: r.date, value: r[key], n: nKey ? r[nKey] : null }));
  };
  const needBg = (title, what, cls) => missingCard(title, what, bg ? 'this series is empty in breadth-groups.json' : 'breadth-groups.json did not load', cls);

  // hero: % above 8 EMA
  cards.hero = safe('Stocks above their 8 EMA', '', 'hero', () => {
    const s = series('above8', 'n');
    if (s.length < 2) return needBg('Stocks above their 8 EMA', 'Share of Russell 3000 stocks closing above their daily 8 EMA', 'hero');
    const v = s.map((x) => x.value), last = s[s.length - 1];
    return card({
      title: 'Stocks above their 8 EMA', cls: 'hero',
      what: `Share of ${cnt(last.n)} Russell 3000 stocks closing above their daily 8 EMA · the fastest breadth read · bars from the 50% line, green above / red below · last ${s.length} sessions`,
      value: `<b class="${dir(last.value, 50)}">${p1(last.value)}</b>`,
      plot: bchart(v, s.map((x) => x.date), { ref: 50, fmt: p0, h: 176, title: '% of stocks above their 8 EMA' }),
      ft: foot({ rng: `${s.length}-session range ${p1(Math.min(...v))} → ${p1(Math.max(...v))}`, chg: tri(last.value, weekAgo(s), (d) => `${d.toFixed(1)} pts`), ao: last.date, aoBehind: behind(last.date) }),
    });
  });
  const maCard = (title, what, pts, cur, wk, pc, rng, ao) => card({
    title, what, value: `<b class="${dir(cur, 50)}">${p1(cur)}</b>`,
    plot: bchart(pts.map((x) => x.value), pts.map((x) => x.date), { ref: 50, fmt: p0, title }),
    ft: foot({ pc, rng, chg: tri(cur, wk, (d) => `${d.toFixed(1)} pts`), ao, aoBehind: behind(ao) }), pc,
  });
  cards.c20 = safe('Above 20-day MA', 'Share of stocks above their 20-day average', '', () => {
    const s = series('above20');
    if (s.length < 2) return needBg('Above 20-day MA', 'Share of stocks above their 20-day average');
    const v = s.map((x) => x.value);
    return maCard('Above 20-day MA', 'Share of stocks above their 20-day average', s, v[v.length - 1], weekAgo(s), null, `${s.length}-session ${p0(Math.min(...v))} → ${p0(Math.max(...v))}`, s[s.length - 1].date);
  });
  cards.c40 = safe('Above 40-day MA', 'Stockbee T2108', '', () => {
    const s60 = arr(mm?.series60?.t2108), hs = obj(mm?.history_stats?.t2108), r0 = obj(arr(mm?.rows)[0]);
    if (s60.length < 2 || !r0 || !fin(r0.t2108)) return missingCard('Above 40-day MA', 'Stockbee T2108, top 3,000 by $ volume', 'internals-series.json market monitor did not load');
    return maCard('Above 40-day MA', 'Stockbee T2108, top 3,000 by $ volume', s60, r0.t2108, weekAgo(s60), hs?.pct_latest, hs && fin(hs.min) && fin(hs.max) ? `${p0(hs.min)} → ${p0(hs.max)}` : '', r0.date);
  });
  const ibCard = (id, title, what) => safe(title, what, '', () => {
    const r = arr(inz?.breadth?.rows).find((x) => x?.id === id);
    const c = arr(inz?.feargreed?.components).find((x) => x?.id === id);
    const wk = ser?.tiles?.[id]?.week_ago?.value;
    if (!r || arr(r.spark).length < 2 || !fin(r.value)) return missingCard(title, what, 'internals.json did not load');
    return maCard(title, what, r.spark, r.value, fin(wk) ? wk : null, r.percentile_pct, c && fin(c.window_min) && fin(c.window_max) ? `${p0(c.window_min)} → ${p0(c.window_max)}` : '', r.as_of);
  });
  cards.c50 = ibCard('pct_above_50dma', 'Above 50-day MA', 'Share of stocks above their 50-day average');
  cards.c200 = ibCard('pct_above_200dma', 'Above 200-day MA', 'Share of stocks above their 200-day average');
  cards.nh = safe('Highs vs lows', 'Stocks at 52-week highs (green) and lows (red)', '', () => {
    const f = (id) => arr(inz?.breadth?.rows).find((x) => x?.id === id);
    const nh = f('new_52w_highs'), nl = f('new_52w_lows'), net = f('new_52w_highs_minus_lows');
    if (!nh || !nl || arr(nh.spark).length < 2 || arr(nh.spark).length !== arr(nl.spark).length) return missingCard('Highs vs lows', 'Stocks at 52-week highs (green) and lows (red)', 'internals.json did not load');
    const wk = ser?.tiles?.new_52w_highs_minus_lows?.week_ago?.value;
    return card({
      title: 'Highs vs lows', what: 'Stocks at 52-week highs (green) and lows (red)',
      value: `<b class="up">${cnt(nh.value)}</b> / <b class="dn">${cnt(nl.value)}</b>`,
      plot: bchart(nh.spark.map((x) => x.value), nh.spark.map((x) => x.date), { down: nl.spark.map((x) => x.value), fmt: cnt, title: 'new 52-week highs vs lows' }),
      ft: foot({ pc: net?.percentile_pct, rng: `net ${sgn0(net?.value)} stocks`, chg: tri(net?.value, fin(wk) ? wk : null, (d) => `${cnt(d)} net`), ao: nh.as_of, aoBehind: behind(nh.as_of) }), pc: net?.percentile_pct,
    });
  });
  cards.ad = safe('Advance-decline', 'Cumulative advancers − decliners (stocks)', '', () => {
    const s = lastN(rows.filter((r) => fin(r.ad_cum) && fin(r.adv) && fin(r.dec)), 60);
    if (s.length < 2) return needBg('Advance-decline', 'Cumulative advancers − decliners (stocks)');
    const last = s[s.length - 1];
    const cum = s.map((r) => ({ date: r.date, value: r.ad_cum }));
    return card({
      title: 'Advance-decline', what: `Cumulative advancers − decliners since ${dmd(bg.meta?.ad_cum_from)} (stocks)`,
      value: `<b class="${ud(last.ad_cum)}">${sgn0(last.ad_cum)}</b>`,
      plot: bchart(s.map((r) => r.ad_cum), s.map((r) => r.date), { ref: 0, colors: s.map((r) => (r.adv > r.dec ? GRN : RED)), fmt: sgn0, title: 'advance-decline line' }),
      ft: foot({ rng: `${s.length}-session ${sgn0(Math.min(...s.map((x) => x.ad_cum)))} → ${sgn0(Math.max(...s.map((x) => x.ad_cum)))}`, chg: tri(last.ad_cum, weekAgo(cum), (d) => `${cnt(d)} stocks`), ao: last.date, aoBehind: behind(last.date) }),
    });
  });
  cards.net = safe('Advancers − decliners', 'Stocks up minus stocks down, each day', '', () => {
    const s = lastN(rows.filter((r) => fin(r.adv) && fin(r.dec)), 60);
    if (s.length < 2) return needBg('Advancers − decliners', 'Stocks up minus stocks down, each day');
    const last = s[s.length - 1];
    return card({
      title: 'Advancers − decliners', what: 'Stocks up minus stocks down, each day',
      value: `<b class="${ud(last.adv - last.dec)}">${sgn0(last.adv - last.dec)}</b>`,
      plot: bchart(s.map((r) => r.adv - r.dec), s.map((r) => r.date), { ref: 0, fmt: sgn0, title: 'net advancers' }),
      ft: foot({ rng: `${cnt(last.adv)} up / ${cnt(last.dec)} down today`, chg: tri(last.adv - last.dec, weekAgo(s.map((x) => ({ date: x.date, value: x.adv - x.dec }))), (d) => `${cnt(d)} stocks`), ao: last.date, aoBehind: behind(last.date) }),
    });
  });
  cards.uv = safe('Up volume', '$ volume in rising stocks as a share of all $ volume', '', () => {
    const s = series('upvol');
    if (s.length < 2) return needBg('Up volume', '$ volume in rising stocks as a share of all $ volume');
    const v = s.map((x) => x.value), last = s[s.length - 1];
    return card({
      title: 'Up volume', what: '$ volume in rising stocks, % of all $ volume',
      value: `<b class="${dir(last.value, 50)}">${p1(last.value)}</b>`,
      plot: bchart(v, s.map((x) => x.date), { ref: 50, fmt: p0, title: 'up volume %' }),
      ft: foot({ rng: `${s.length}-session ${p1(Math.min(...v))} → ${p1(Math.max(...v))}`, chg: tri(last.value, weekAgo(s), (d) => `${d.toFixed(1)} pts`), ao: last.date, aoBehind: behind(last.date) }),
    });
  });
  cards.u4 = safe('Up / down 4%', 'Stocks up 4%+ (green) and down 4%+ (red) on the day', '', () => {
    const u = arr(mm?.series60?.up4), d = arr(mm?.series60?.down4), r0 = obj(arr(mm?.rows)[0]), hs = obj(mm?.history_stats?.ratio10);
    if (u.length < 2 || u.length !== d.length || !r0) return missingCard('Up / down 4%', 'Stocks up 4%+ (green) and down 4%+ (red) on the day', 'internals-series.json market monitor did not load');
    const pc = hs?.pct_latest;
    return card({
      title: 'Up / down 4%', what: 'Stocks up 4%+ (green) and down 4%+ (red) on the day',
      value: `<b class="up">${cnt(r0.up4)}</b> / <b class="dn">${cnt(r0.down4)}</b>`,
      plot: bchart(u.map((x) => x.value), u.map((x) => x.date), { down: d.map((x) => x.value), fmt: cnt, title: 'stocks up 4% vs down 4%' }),
      ft: foot({ pc, rng: `10-day ratio ${fin(r0.ratio10) ? `${r0.ratio10.toFixed(2)}×` : NM}`, chg: tri(r0.up4 - r0.down4, weekAgo(u.map((x, i) => ({ date: x.date, value: x.value - d[i].value }))), (q) => `${cnt(q)} net`, 'net vs 1 wk'), ao: r0.date, aoBehind: behind(r0.date) }), pc,
    });
  });
  cards.st = safe('±2 ATR stretch', 'Share of stocks 2 ATR above / below their 8 EMA', '', () => {
    const a = arr(mm?.series60?.ext_above2_pct), b = arr(mm?.series60?.ext_below2_pct), r0 = obj(arr(mm?.rows)[0]), hs = obj(mm?.history_stats?.ext_below2_pct);
    if (a.length < 2 || a.length !== b.length || !r0) return missingCard('±2 ATR stretch', 'Share of stocks 2 ATR above / below their 8 EMA', 'internals-series.json market monitor did not load');
    const pc = hs?.pct_latest;
    return card({
      title: '±2 ATR stretch', tag: '<span class="chip g">MR</span> ', what: 'Stocks ≥2 ATR above (green) / below (red) their 8 EMA',
      value: `<b class="up">${plain(r0.ext_above2_pct, 1)}</b> / <b class="dn">${plain(r0.ext_below2_pct, 1)}</b>`,
      plot: bchart(a.map((x) => x.value), a.map((x) => x.date), { down: b.map((x) => x.value), fmt: (v) => `${v.toFixed(1)}%`, title: 'stocks stretched 2 ATR from their 8 EMA' }),
      ft: foot({ pc, rng: hs && fin(hs.min) && fin(hs.max) ? `below, 2-yr ${plain(hs.min, 1)} → ${plain(hs.max, 1)}` : '', chg: tri(r0.ext_below2_pct, weekAgo(b), (q) => `${q.toFixed(1)} pts`, 'below, vs 1 wk'), ao: r0.date, aoBehind: behind(r0.date) }), pc,
    });
  });
  return cards;
}

function fearCards(D) {
  const bg = obj(D.bg), inz = obj(D.internals), ser = obj(D.series), reg = obj(D.regime);
  const rows = arr(bg?.breadth);
  const asof = bg?.as_of || null;
  const behind = (ao) => !!(ao && asof && ao < asof);
  const comp = (id) => arr(inz?.feargreed?.components).find((c) => c?.id === id);
  const tile = (id) => obj(ser?.tiles?.[id]);
  const sgp = (v) => sg(v, 2, '%');
  const pts2 = (v) => sg(v, 2, ' pts');
  const out = [];
  const fgt = (title, what, id, f, ref, note, chf) => safe(title, what, '', () => {
    const c = comp(id), t = tile(id);
    if (!c || !t || arr(t.spark).length < 2 || !fin(c.value)) return missingCard(title, what, 'internals.json or internals-series.json did not load');
    const rf = ref === 'median' ? c.window_median : ref;
    return card({
      title, what, value: `<b>${f(c.value)}</b>`,
      plot: bchart(t.spark.map((x) => x.value), t.spark.map((x) => x.date), { ref: rf, fmt: f, title }),
      ft: foot({ pc: c.percentile_pct, rng: fin(c.window_min) && fin(c.window_max) ? `${f(c.window_min)} → ${f(c.window_max)}` : '', chg: tri(c.value, t.week_ago?.value, chf || f), note: note || '', ao: c.as_of, aoBehind: behind(c.as_of) }), pc: c.percentile_pct,
    });
  });
  // 1 momentum: regime-2y spy.v50 (its own as-of; dates are the session dates that end on that as-of)
  out.push(safe('1 · Market momentum', 'SPY % above / below its 50-day average', '', () => {
    const v = obj(reg?.spy?.v50);
    if (!v || arr(v.spark).length < 2 || !fin(v.v)) return missingCard('1 · Market momentum', 'SPY % above / below its 50-day average', 'regime-2y.json did not load');
    const days = rows.map((r) => r.date), end = days.indexOf(reg.as_of), n = v.spark.length;
    const dates = end >= n - 1 ? days.slice(end - n + 1, end + 1) : [];
    return card({
      title: '1 · Market momentum', what: 'SPY % above / below its 50-day average', value: `<b>${sgp(v.v)}</b>`,
      plot: bchart(v.spark, dates, { ref: 0, fmt: sgp, title: 'SPY vs its 50-day average' }),
      ft: foot({ pc: v.p, rng: Array.isArray(v.range) ? `${sgp(v.range[0])} → ${sgp(v.range[1])}` : '', chg: tri(v.v, v.wk, (d) => `${d.toFixed(2)} pts`), note: 'CNN: S&amp;P 500 vs 125-day; here SPY vs 50-day', ao: reg.as_of, aoBehind: behind(reg.as_of) }), pc: v.p,
    });
  }));
  // 2 price strength: new highs - new lows
  out.push(safe('2 · Price strength', 'New 52-week highs − new lows', '', () => {
    const c = comp('new_52w_highs_minus_lows'), t = tile('new_52w_highs_minus_lows');
    if (!c || !t || arr(t.spark).length < 2) return missingCard('2 · Price strength', 'New 52-week highs − new lows', 'internals.json did not load');
    return card({
      title: '2 · Price strength', what: 'New 52-week highs − new lows (stocks)', value: `<b>${sgn0(c.value)}</b>`,
      plot: bchart(t.spark.map((x) => x.value), t.spark.map((x) => x.date), { ref: 0, fmt: sgn0, title: 'new highs minus new lows' }),
      ft: foot({ pc: c.percentile_pct, rng: `${sgn0(c.window_min)} → ${sgn0(c.window_max)}`, chg: tri(c.value, t.week_ago?.value, (d) => `${cnt(d)} stocks`), note: 'Line = 0', ao: c.as_of, aoBehind: behind(c.as_of) }), pc: c.percentile_pct,
    });
  }));
  // 3 price breadth: up-volume share (CNN uses the McClellan Volume Summation)
  out.push(safe('3 · Price breadth', '$ volume in rising stocks, % of all', '', () => {
    const s = lastN(rows.filter((r) => fin(r.upvol)), 60);
    if (s.length < 2) return missingCard('3 · Price breadth', '$ volume in rising stocks, % of all', bg ? 'breadth-groups.json has no up-volume series' : 'breadth-groups.json did not load');
    const last = s[s.length - 1], pts = s.map((r) => ({ date: r.date, value: r.upvol }));
    return card({
      title: '3 · Price breadth', what: '$ volume in rising stocks, % of all', value: `<b>${p1(last.upvol)}</b>`,
      plot: bchart(s.map((r) => r.upvol), s.map((r) => r.date), { ref: 50, fmt: p1, title: 'up volume share' }),
      ft: foot({ rng: `${s.length}-session ${p1(Math.min(...s.map((x) => x.upvol)))} → ${p1(Math.max(...s.map((x) => x.upvol)))}`, chg: tri(last.upvol, weekAgo(pts), (d) => `${d.toFixed(1)} pts`), note: 'CNN: McClellan Volume Summation', ao: last.date, aoBehind: behind(last.date) }),
    });
  }));
  out.push(fgt('4 · Put / call', 'Cboe equity put volume ÷ call volume', 'cboe_put_call_equity', (v) => `${v.toFixed(2)}×`, 'median', 'Line = 2-yr median · CNN: 5-day avg', (d) => `${d.toFixed(2)}×`));
  out.push(fgt('5 · Volatility', 'VIX, S&amp;P 500 30-day implied volatility', 'vix', (v) => `${v.toFixed(2)} pts`, 'median', 'Line = 2-yr median · CNN: VIX vs 50-day', (d) => `${d.toFixed(2)} pts`));
  out.push(fgt('6 · Junk bond demand', 'HYG ÷ IEF, 20-session % change', 'hyg_ief_ratio_change_20d', sgp, 0, 'Proxy: FRED high-yield spread not available', (d) => `${d.toFixed(2)} pts`));
  out.push(fgt('7 · Safe haven demand', 'SPY 20-day return − TLT 20-day return', 'spy_tlt_20d_return_spread', pts2, 0, 'Line = 0 pts', (d) => `${d.toFixed(2)} pts`));
  out.push(fgt('+ · VIX term structure', 'VIX ÷ VIX3M · above 1.00× = near-term fear', 'vix_over_vix3m', (v) => `${v.toFixed(3)}×`, 1.0, 'Line = 1.00× · above = near-term fear', (d) => `${d.toFixed(3)}×`));
  return out;
}

// ---------- tape strip ----------
const heat = (v, m) => `background:rgba(${v > 0 ? '81,192,131' : '225,114,114'},${(Math.min(1, Math.abs(v) / m) * 0.42 + 0.06).toFixed(2)})`;
export function stripHtml(bg) {
  const idx = arr(bg?.tape?.indexes), sec = arr(bg?.tape?.sector_etfs);
  if (!idx.length && !sec.length) return `<div class="bx-tape"><div class="sxl">Index and sector strip: ${NM}${bg ? ' (breadth-groups.json has no tape)' : ' (breadth-groups.json did not load)'}</div></div>`;
  const ichip = (m) => `<div class="ixc"><b>${esc(m.t)}</b><span class="${ud(m.d1)}">${sg(m.d1)}</span><small><span class="${ud(m.d5)}">${sg(m.d5)}</span> 5d · ${sg(m.x, 2, '×')} ATR</small></div>`;
  const mx = Math.max(0.01, ...sec.map((r) => Math.abs(r.d1)).filter(fin));
  const sx = sec.map((r) => `<div class="sx" style="${fin(r.d1) ? heat(r.d1, mx) : ''}" title="${esc(r.name || '')}"><b>${esc(r.t)}</b><span>${sg(r.d1)}</span><small>${sg(r.d5)} 5d</small></div>`).join('');
  return `<div class="bx-tape">${idx.map(ichip).join('')}${idx.length && sec.length ? '<div class="sep"></div>' : ''}${sec.length ? `<div class="sxl">Sector ETFs · today, tint = size of move</div>${sx}` : ''}</div>`;
}

// ---------- groups ----------
export function groupsHtml(bg, asofChip) {
  const G = arr(bg?.groups).filter((g) => g && typeof g.group === 'string');
  if (!G.length) return `<section class="panel bx-gr"><h2>Where money is going · your 25 groups</h2><p class="sub">${NM}: ${bg ? 'breadth-groups.json has no groups' : 'breadth-groups.json did not load'}.</p></section>`;
  const list = (key, win, title) => {
    const A = [...G].filter((g) => fin(g[key])).sort((a, b) => b[key] - a[key]);
    const sc = Math.max(0.01, ...A.map((g) => Math.abs(g[key])));
    const rows = A.map((g, i) => {
      const v = g[key], w = Math.min(1, Math.abs(v) / sc) * 50;
      const ol = arr(g.skew).some((o) => o.win === win);
      return `<div class="gr"><span class="gk">${i + 1}</span><span class="gn" title="${esc(gname(g.group))}: ${cnt(g.n)} stocks, ${fin(g.above8_pct) ? `${g.above8_pct.toFixed(0)}%` : NM} above 8 EMA">${esc(gname(g.group))}${ol ? '<sup>*</sup>' : ''}</span><span class="gb"><i class="${v > 0 ? 'up' : 'dn'}" style="${v > 0 ? 'left' : 'right'}:50%;width:${w.toFixed(1)}%"></i></span><b class="gv ${ud(v)}">${sg(v)}</b><span class="ge">${fin(g.above8_pct) ? `${g.above8_pct.toFixed(0)}%` : NM}</span></div>`;
    }).join('');
    return `<div class="gl"><h3>${title}</h3><div class="gr gh"><span class="gk">#</span><span class="gn">Group</span><span class="gb">−  ·  +</span><span class="gv">median</span><span class="ge">&gt;8EMA</span></div>${rows}</div>`;
  };
  const both = G.filter((g) => g.d1_med > 0 && g.d5_med > 0).length, dnBoth = G.filter((g) => g.d1_med < 0 && g.d5_med < 0).length;
  const bw = (t, a) => `<div class="bw"><b>${t} <span>${a.length} ${a.length === 1 ? 'group' : 'groups'}</span></b><p>${a.length ? esc(a.map((g) => gname(g.group)).join(' · ')) : 'none'}</p></div>`;
  const bk = (f) => G.filter(f);
  const both4 = `<div class="bws"><h3>Both windows</h3><div class="bwg">${bw('<i class="up">Up</i> today and 5-day', bk((g) => g.d1_med > 0 && g.d5_med > 0))}${bw('<i class="dn">Down</i> today and 5-day', bk((g) => g.d1_med < 0 && g.d5_med < 0))}${bw('Up today, <i class="dn">down</i> 5-day', bk((g) => g.d1_med > 0 && g.d5_med < 0))}${bw('Down today, <i class="up">up</i> 5-day', bk((g) => g.d1_med < 0 && g.d5_med > 0))}</div></div>`;
  const notes = G.flatMap((g) => arr(g.skew).map((o) => `${gname(g.group)}: ${o.t} ${sg(o.v, Math.abs(o.v) >= 100 ? 0 : 1)} ${o.win === 'd1' ? 'today' : '5-day'}`));
  return `<section class="panel bx-gr"><h2>Where money is going · your ${G.length} groups <span class="chip">${esc(asofChip)}</span></h2>
<p class="sub">Median member's % move, strongest on top. Last column = members above their 8 EMA. Up both windows: ${both} groups · down both: ${dnBoth}.</p>
<div class="g2">${list('d1_med', 'd1', 'Today')}${list('d5_med', 'd5', '5-day')}</div>
${notes.length ? `<p class="fn">* One name skews the group's mean (median used): ${esc(notes.join('; '))}.</p>` : ''}${both4}</section>`;
}

// ---------- leaders and laggards ----------
export function leadersHtml(bg, asofChip) {
  const L = obj(bg?.leaders);
  if (!L) return `<section class="panel bx-ll"><h2>Leaders and laggards</h2><p class="sub">${NM}: ${bg ? 'breadth-groups.json has no leaders' : 'breadth-groups.json did not load'}.</p></section>`;
  const bar = (v, sc) => `<span class="gb"><i class="${v > 0 ? 'up' : 'dn'}" style="${v > 0 ? 'left' : 'right'}:50%;width:${(Math.min(1, Math.abs(v) / sc) * 50).toFixed(1)}%"></i></span>`;
  const etfs = (a) => arr(a).filter((r) => r && fin(r.d5)).sort((x, y) => y.d5 - x.d5);
  const S = etfs(L.sector_etfs), I = etfs(L.industry_etfs);
  const has20 = [...S, ...I].some((r) => fin(r.d20));
  const k20 = has20 ? '' : '0';
  const bar1 = (v, sc) => `<span class="gb one"><i class="${v > 0 ? 'up' : 'dn'}" style="left:0;width:${(Math.min(1, Math.abs(v) / sc) * 100).toFixed(1)}%"></i></span>`;
  const lt = (cls, t) => `<span class="lt ${cls}">${t}</span>`;
  const empty = (t) => `<div class="lp"><h3>${t}</h3><p class="fn">${NM}</p></div>`;
  const c20 = (r) => (has20 ? `<span class="lx ${ud(r.d20)}">${sg(r.d20, 1)}</span>` : '');
  const h20 = has20 ? '<span class="lx">20-day</span>' : '';
  const hdrS = `<div class="lr lh k-s${k20}"><span class="ln">ETF</span><span class="lg">Name</span><span class="gb">bar = 5-day</span><span class="lv">5-day</span>${h20}<span class="lx">today</span><span class="lx">×ATR</span></div>`;
  const hdrI = `<div class="lr lh k-i${k20}"><span class="ln">ETF</span><span class="gb">bar = 5-day</span><span class="lv">5-day</span>${h20}<span class="lx">today</span><span class="lx">×ATR</span></div>`;
  const rowS = (r, sc) => `<div class="lr k-s${k20}"><span class="ln"><b>${esc(r.t)}</b></span><span class="lg" title="${esc(r.name || '')}">${esc(r.name && r.name !== r.t ? r.name : '')}</span>${bar(r.d5, sc)}<b class="lv ${ud(r.d5)}">${sg(r.d5, 1)}</b>${c20(r)}<span class="lx ${ud(r.d1)}">${sg(r.d1, 1)}</span><span class="lx ${ud(r.x)}">${sg(r.x, 1, '×')}</span></div>`;
  const rowI = (r, sc) => `<div class="lr k-i${k20}"><span class="ln"><b>${esc(r.t)}</b></span>${bar(r.d5, sc)}<b class="lv ${ud(r.d5)}">${sg(r.d5, 1)}</b>${c20(r)}<span class="lx ${ud(r.d1)}">${sg(r.d1, 1)}</span><span class="lx ${ud(r.x)}">${sg(r.x, 1, '×')}</span></div>`;
  // scoreboard: counts from the funds above (no new data)
  const med = (a) => { const v = a.map((r) => r.d5).sort((x, y) => x - y); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
  const sbRow = (lab, A) => `<div class="lr sb${k20}"><span class="ln">${lab} <small>${A.length}</small></span><span class="lx">${A.filter((r) => r.d1 > 0).length} of ${A.length}</span><span class="lx">${A.filter((r) => r.d5 > 0).length} of ${A.length}</span>${has20 ? `<span class="lx">${A.filter((r) => r.d20 > 0).length} of ${A.length}</span>` : ''}<span class="lx ${ud(med(A))}">${sg(med(A), 1)}</span></div>`;
  const sbHead = `<div class="lr lh sb${k20}"><span class="ln">Funds up</span><span class="lx">today</span><span class="lx">5-day</span>${has20 ? '<span class="lx">20-day</span>' : ''}<span class="lx">median 5-day</span></div>`;
  const score = S.length || I.length ? `<div class="sbd"><h4>Scoreboard</h4>${sbHead}${S.length ? sbRow('Sector ETFs', S) : ''}${I.length ? sbRow('Industry / theme ETFs', I) : ''}</div>` : '';
  const sPanel = S.length ? (() => { const sc = Math.max(0.01, ...S.map((r) => Math.abs(r.d5))); return `<div class="lp lp-s"><h3>Sector ETFs <small>all ${S.length}, ranked by 5-day</small></h3>${hdrS}${S.map((r) => rowS(r, sc)).join('')}${score}</div>`; })() : empty('Sector ETFs');
  let iStrong = empty('Industry and theme ETFs'), iWeak = '';
  if (I.length) {
    const sc = Math.max(0.01, ...I.map((r) => Math.abs(r.d5)));
    const k = Math.floor(I.length / 2);
    const top = I.slice(0, k), bot = I.slice(k).reverse();
    iStrong = `<div class="lp lp-i"><h3>${lt('up', `Strongest ${top.length}`)} Industry and theme ETFs <small>of ${I.length}, by 5-day</small></h3>${hdrI}${top.map((r) => rowI(r, sc)).join('')}</div>`;
    iWeak = `<div class="lp lp-i"><h3>${lt('dn', `Weakest ${bot.length}`)} Industry and theme ETFs <small>of ${I.length}, worst first</small></h3>${hdrI}${bot.map((r) => rowI(r, sc)).join('')}</div>`;
  }
  const stocks = obj(L.stocks15) || obj(L.stocks) || {};
  const stockBlock = (win, side, a, other) => {
    const key = win === 'd1' ? 'd1' : 'd5', oth = key === 'd1' ? 'd5' : 'd1';
    const rows = arr(a).filter((r) => r && fin(r[key]));
    const nm = win === 'd1' ? 'today' : '5-day';
    const ttl = `${lt(side === 'up' ? 'up' : 'dn', `${side === 'up' ? 'Strongest' : 'Weakest'} ${rows.length}`)} Stocks ${nm}`;
    if (!rows.length) return `<div class="lp lp-t"><h3>${ttl}</h3><p class="fn">${NM}</p></div>`;
    const sc = Math.max(0.01, ...[...rows, ...arr(other).filter((r) => r && fin(r[key]))].map((r) => Math.abs(r[key])));
    const tg = (r) => (r.tag ? esc(r.tag_kind === 'group' ? gname(r.tag) : r.tag) : NM);
    return `<div class="lp lp-t"><h3>${ttl} <small>${side === 'up' ? 'best first' : 'worst first'}</small></h3><div class="lr lh k-t"><span class="ln">Stock</span><span class="lg">Your group, else sector</span><span class="gb">bar = ${nm}</span><span class="lv">${nm}</span><span class="lx">${oth === 'd1' ? 'today' : '5-day'}</span><span class="lx">×ATR</span></div>${rows.map((r) => `<div class="lr k-t"><span class="ln"><b>${esc(r.t)}</b></span><span class="lg" title="${tg(r)}">${tg(r)}</span>${bar1(r[key], sc)}<b class="lv ${ud(r[key])}">${sg(r[key], 1)}</b><span class="lx ${ud(r[oth])}">${sg(r[oth], 1)}</span><span class="lx ${ud(r.x)}">${sg(r.x, 1, '×')}</span></div>`).join('')}</div>`;
  };
  const m = obj(bg?.meta), cut = obj(m?.cutoffs), u = obj(m?.universe);
  const held = arr(m?.held_out).map((h) => `${h.t} (${sg(h.chg, 1)} on ${dmd(h.date)}, split-shaped)`).join('; ');
  const fn = cut && u ? `Stocks: 20-day average $ volume ≥ $${cnt(cut.dollar_volume_20d_usd_m)}M, market cap ≥ $${cnt(cut.market_cap_usd_m)}M, price ≥ $${fin(cut.price_usd) ? cut.price_usd.toFixed(2) : NM} → ${cnt(u.in_stock_lists)} of ${cnt(u.mrmap_rows)} Russell 3000 names. Held out: ${esc(held || 'none')}.` : `Stock cut-off: ${NM}.`;
  return `<section class="panel bx-ll"><h2>Leaders and laggards <span class="chip">${esc(asofChip)}</span><span class="hsub">bars from a centre line · green right = up, red left = down · ×ATR = distance from the daily 8 EMA</span></h2>
<h3 class="bandh">Funds · sector ETFs and industry / theme ETFs</h3>
<div class="lband lb-e">${sPanel}${iStrong}${iWeak}</div>
<h3 class="bandh">Stocks · past the cut-off</h3>
<div class="lband lb-t">${stockBlock('d1', 'up', stocks.up1, stocks.dn1)}${stockBlock('d1', 'dn', stocks.dn1, stocks.up1)}${stockBlock('d5', 'up', stocks.up5, stocks.dn5)}${stockBlock('d5', 'dn', stocks.dn5, stocks.up5)}</div>
<p class="fn">${fn}</p></section>`;
}

// ---------- Deep view ----------
function flowsNote(inz, asof) {
  const fl = obj(inz?.flows), wk = obj(inz?.meta?.flows_week);
  if (!fl) return `<p class="sub">ETF flows: ${NM} (internals.json did not load).</p>`;
  const to = wk?.to, lag = validDay(to) && validDay(asof) ? Math.round((Date.parse(`${asof}T12:00:00Z`) - Date.parse(`${to}T12:00:00Z`)) / 864e5) : null;
  const stale = lag != null && lag > 8;
  const total = obj(fl.total);
  const zero = total && total.stale_count != null && total.fund_count ? `${cnt(total.stale_count)} of ${cnt(total.fund_count)} funds flagged "no update"` : '';
  return `<p class="sub">Week ${esc(dmd(wk?.from))} → ${esc(dmd(to))} (Thursday to Thursday)${stale ? ` <span class="chip g">STALE · ${lag} days before the session</span>` : ''}${zero ? ` · ${esc(zero)}` : ''}. A week the feed wrote as $0 for every fund is not a measured week.</p>`;
}
export function deepHtml(D, asof) {
  const inz = obj(D.internals), ser = obj(D.series), mm = obj(ser?.market_monitor);
  const ix = (inner) => `<div class="ix">${inner}</div>`;
  const miss = (what, why) => `<p class="sub">${esc(what)}: ${NM} (${esc(why)}).</p>`;
  const guard = (fn, what, why) => { try { const h = fn(); return h || miss(what, why); } catch (e) { return miss(what, 'could not draw'); } };
  const sections = [
    `<section class="sec panel bx-regime" data-sk-label="Regime page"><h2>Regime page</h2><div id="bxR2Slot"></div><div id="bxRegimeHost"><div class="loading-card">Loading the Regime page…</div></div></section>`,
    `<section class="sec panel" data-sk-label="Market Monitor"><h2>Market Monitor · newest session on top <span class="chip">${esc(dshort(mm?.as_of))} close</span></h2><p class="sub">Stockbee-style counts, top 3,000 stocks by $ volume. Counts are stocks.</p>${ix(guard(() => renderMonitor(mm), 'Market Monitor', 'internals-series.json did not load'))}</section>`,
    `<section class="sec panel" data-sk-label="After similar days"><h2>After similar days · mean-reversion lens</h2><p class="sub">Past sessions whose 2-yr percentile sat in the same 20-point band as the latest session, and what SPY and IWM did next (close to close). Descriptive, not an edge claim.</p>${ix(guard(() => renderForward(mm), 'After similar days', 'internals-series.json did not load'))}</section>`,
    `<section class="sec panel" data-sk-label="Fear and greed table"><h2>Fear and greed · every raw series as a table</h2><p class="sub">Each series against its own ~2-year history. No composite.</p>${ix(guard(() => renderComponents(inz?.feargreed), 'Fear and greed table', 'internals.json did not load'))}</section>`,
    `<section class="sec panel" data-sk-label="ETF flows"><h2>ETF net flows by theme</h2>${flowsNote(inz, asof)}${ix(guard(() => `${renderRotation(inz?.flows)}${renderTopFlows(inz?.flows?.top_inflows, 'in')}${renderTopFlows(inz?.flows?.top_outflows, 'out')}`.trim(), 'ETF flows', 'no flow rows'))}</section>`,
    sourcesHtml(D),
  ];
  return `<details class="deep" data-sk-deep="breadth" id="bxDeep"><summary>Deep view <span>Regime page · Market Monitor · after similar days · fear/greed table · ETF flows · sources</span></summary><div class="body">${sections.join('')}</div></details>`;
}
function sourcesHtml(D) {
  const bg = obj(D.bg), m = obj(bg?.meta), srcs = arr(m?.sources);
  const gaps = arr(m?.gaps);
  const missing = Object.entries(D.errors || {}).map(([k, v]) => `<li><b>${esc(k)}</b>: ${NM} (${esc(v)})</li>`).join('');
  return `<section class="sec panel" data-sk-label="Definitions"><h2>Sources and definitions</h2><p class="note">
<b>Breadth, groups, leaders, tape</b>: breadth-groups.json (built ${esc(mtLabel(m?.built_mt))}); ${esc(srcs.join(' · ') || 'sources')}. 1-day % = close / prior close − 1; 5-day % = close / close 5 sessions earlier − 1; ×ATR = (close − 8 EMA) ÷ Wilder ATR14. Group number = median member (equal weight). Breadth universe: Russell 3000 names, split-suspect names left out.
<b>50 / 200-day, highs and lows, put/call, VIX, HYG/IEF, SPY − TLT</b>: internals.json and internals-series.json; percentile = mid-rank within the trailing ~2 years. <b>T2108, 4% counts, ±2 ATR stretch</b>: Market Monitor in internals-series.json. <b>Momentum</b>: regime-2y.json.
<b>Not measured</b>: 2-year percentile for % above 8 EMA, % above 20-day, advance-decline, up volume (60 sessions shown); CNN Fear &amp; Greed, AAII and NAAIM are not collected.${m?.fear_greed_note ? ` ${esc(m.fear_greed_note)}.` : ''}${gaps.length ? ` Feed gaps: ${esc(gaps.join('; '))}.` : ''}</p>${missing ? `<ul class="nmlist">${missing}</ul>` : ''}</section>`;
}

// ---------- whole page ----------
/** D = { bg, internals, series, tape, regime, mrmap, errors:{file:reason} }. Returns the page HTML (no regime body: the host fills it). */
export function renderBreadthPage(D) {
  const bg = obj(D?.bg), asof = bg?.as_of || obj(D?.internals)?.meta?.feargreed_as_of || null;
  const chipTxt = asof ? `${dshort(asof)} close` : `session ${NM}`;
  const B = breadthCards(D || {});
  const F = fearCards(D || {});
  const meta = [
    `Session <b>${esc(asof ? `${dshort(asof)}, ${asof.slice(0, 4)}` : NM)}</b> close`,
    `groups and breadth built ${esc(mtLabel(bg?.meta?.built_mt))}`,
    `stocks from mrmap (built ${esc(mtLabel(obj(D?.mrmap)?.built_mt))})`,
    `fear/greed and 50/200-day built ${esc(mtLabel(obj(D?.internals)?.meta?.generated_at_mt))}`,
    'times MT',
  ].join(' · ');
  const built = stampIso(bg?.meta?.built_mt);
  const root = `<div class="sk bx"${asof ? ` data-asof="${esc(asof)}"` : ''}${built ? ` data-built="${esc(built)}"` : ''} style="display:block">`;
  const breadthSec = `<section class="panel bx-charts"><h2>Market breadth <span class="chip">${esc(chipTxt)}</span><span class="hsub">bars = last 60 sessions · gold dashed line = reference · gold card = 2-yr extreme (≤5th or ≥95th percentile)</span></h2>
<div class="cgrid">${B.hero}${B.c20}${B.c40}${B.c50}${B.c200}${B.nh}${B.ad}${B.net}${B.uv}${B.u4}${B.st}</div></section>`;
  const fgSec = `<section class="panel bx-fgc"><h2>Fear and greed · the components <span class="chip">${esc(chipTxt)}</span><span class="hsub">CNN's seven inputs, each raw against its own history · no composite score · gold dashed line = reference (0, 50%, 1.00× or the 2-yr median)</span></h2>
<div class="fgrid">${F.join('')}</div></section>`;
  return `${root}<div class="head"><h1>Breadth</h1><span class="bx-meta">${meta}</span></div>${stripHtml(bg)}
<div class="bx-top">${breadthSec}${groupsHtml(bg, chipTxt)}</div>${fgSec}${leadersHtml(bg, chipTxt)}
<div class="bx-deepwrap">${deepHtml(D || {}, asof)}</div></div>`;
}

// ---------- loading + mounting ----------
const FILES = { bg: './data/breadth-groups.json', internals: './data/internals.json', series: './data/internals-series.json', tape: './data/breadth-tape.json', regime: './data/regime-2y.json', mrmap: './data/mrmap.json' };
async function getJson(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
export async function loadBreadthData(fetcher = getJson) {
  const keys = Object.keys(FILES);
  const res = await Promise.allSettled(keys.map((k) => fetcher(FILES[k])));
  const D = { errors: {} };
  res.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value && typeof r.value === 'object') D[keys[i]] = r.value;
    else D.errors[FILES[keys[i]].replace('./data/', '')] = r.status === 'rejected' ? String(r.reason?.message || r.reason) : 'empty file';
  });
  return D;
}

/** host: the element to draw into. opts.regime: () => html string for the Deep view's Regime page (app.js owns that render). */
export function mountBreadth(host, opts = {}) {
  if (!host) return null;
  if (!document.getElementById('internalsTabCss')) { const st = document.createElement('style'); st.id = 'internalsTabCss'; st.textContent = IX_CSS + IX_CSS2; document.head.appendChild(st); }
  const ctl = { data: null };
  let lastRegime = null;
  ctl.refreshRegime = () => {
    const el = host.querySelector('#bxRegimeHost');
    if (!el || typeof opts.regime !== 'function') return;
    let html = '';
    try { html = opts.regime(); } catch (e) { html = ''; }
    // The old Regime page has its own section buttons; two of its names (After similar days, Definitions) repeat the outer ones, so they are renamed here.
    html = String(html || '').split('data-sk-label="After similar days"').join('data-sk-label="Regime: after similar days"').split('data-sk-label="Definitions"').join('data-sk-label="Regime: definitions"');
    const next = html || `<p class="sub">Regime page: ${NM} (the regime snapshot did not load).</p>`;
    // The board repaints this surface on every refresh; redrawing identical HTML would reset the inner buttons and flash the page.
    if (next === lastRegime && el.firstChild) return;
    lastRegime = next;
    el.innerHTML = next;
  };
  const setTop = () => { const nav = document.querySelector('.view-tabs'); host.style.setProperty('--bx-top', `${nav ? Math.ceil(nav.getBoundingClientRect().height) : 40}px`); };
  setTop(); window.addEventListener('resize', setTop);
  // Switching sections changes the page height; keep the button row where it was on screen so the page does not jump.
  host.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('.bx-deepwrap > .sk-secbar button') : null;
    if (!b) return;
    const bar = b.closest('.sk-secbar');
    const was = bar.getBoundingClientRect().top;
    const fix = () => { const bar2 = host.querySelector('.bx-deepwrap > .sk-secbar'); if (!bar2) return; const d = bar2.getBoundingClientRect().top - was; if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: 'instant' }); };
    requestAnimationFrame(() => { fix(); requestAnimationFrame(fix); });
    setTimeout(fix, 250);
  });
  // The earlier Regime page also has a part that mounts itself (rc2-regime.mjs, host #r2Regime, placed above this tab's host).
  // Move that host, with its listeners, into the Deep view's Regime section; watch briefly in case it mounts after us.
  const adoptR2 = () => {
    const slot = host.querySelector('#bxR2Slot'), r2 = document.getElementById('r2Regime');
    if (!slot || !r2) return false;
    if (!slot.contains(r2)) slot.appendChild(r2);
    return true;
  };
  ctl.adoptR2 = adoptR2;
  host.innerHTML = '<div class="loading-card">Loading Breadth…</div>';
  ctl.ready = loadBreadthData().then((D) => {
    ctl.data = D;
    host.innerHTML = renderBreadthPage(D);
    ctl.refreshRegime();
    if (!adoptR2() && typeof MutationObserver !== 'undefined') {
      const par = document.getElementById('breadthAsOf')?.parentNode || document.body;
      const mo = new MutationObserver(() => { if (adoptR2()) mo.disconnect(); });
      mo.observe(par, { childList: true });
      setTimeout(() => mo.disconnect(), 20000);
    }
  });
  return ctl;
}
