// breadth-tab.mjs: Breadth V3 — Full Expanded 4-Section Prep Cockpit (Dec 20, 2026)
// Built in Austin's locked flat charcoal skin (#0b0d10 / #101318, muted gold #c98c32 8EMA, plum #711e7f BB).
// Legacy Regime / Event Odds / Futures Positioning / Economic Releases are cleanly removed from Breadth.
// All 4 core sections are ALWAYS VISIBLE top-to-bottom (zero hidden sub-tab bubbles):
//   1 · Pulse & Breadth (SC vs ML/LC split + 5 MR Fuel gauges + full 8-card MA & Internals ladder)
//   2 · Money Flow & 25 Groups (11-Sector & 25-Group Heatmap + Clickable Members + 4-Quadrant Rotation + Ranked 25 Groups)
//   3 · Fear, Vol & Credit (6 raw Fear/Vol/Credit sparkbars + compact 10-session Stockbee Market Monitor & After Similar Days)
//   4 · ETFs & Stock Leaders (11 Sector ETFs + Top/Bottom 12 Industry ETFs + Stock Leaders & Laggards 1d/5d)
// Clicking ANY ticker, ETF, or group member opens a quick pop-up TradingView chart right over Breadth (2M/10M/1H/D + Shift ruler).
import { mtWallToIso } from './internals-tab.mjs?v=V2.28.2';
import { attachChart, normalizeBars, redraw } from './chart-core.mjs?v=V2.28.2';

const MINUS = '−';
const GRN = '#5ea87e';
const RED = '#c46b72';
const GOLD = '#c98c32';
const GRY = '#8d949e';
const NM = 'not measured';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const fin = (v) => typeof v === 'number' && Number.isFinite(v);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const arr = (a) => (Array.isArray(a) ? a : []);
const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : null);
const grpNum = (v, d = 0) => Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

export function sg(v, d = 1, u = '%') {
  if (!fin(v)) return 'n/a';
  if (Number(Math.abs(v).toFixed(d)) === 0) return `${(0).toFixed(d)}${u}`;
  return `${v > 0 ? '+' : MINUS}${grpNum(v, d)}${u}`;
}
export const ud = (v) => (!fin(v) || Number(Math.abs(v).toFixed(2)) === 0 ? '' : v > 0 ? 'pos' : 'neg');
const px = (v) => (!fin(v) ? 'n/a' : `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`);
const validDay = (s) => typeof s === 'string' && DAY_RE.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));
export function dmd(iso) { if (!validDay(iso)) return ''; const d = new Date(`${iso}T12:00:00Z`); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; }
export function dshort(iso) { if (!validDay(iso)) return NM; const d = new Date(`${iso}T12:00:00Z`); return `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; }
export function gname(g) {
  return String(g ?? '').split(/\s+/).filter(Boolean).map((w) => (w === 'AI' || w === 'EV' ? w : w === 'AND' ? '&' : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
}
function stampIso(s) {
  if (typeof s !== 'string') return '';
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2}) ?(AM|PM) MT$/i.exec(s.trim());
  if (m) return mtWallToIso(`${m[1]} ${String((+m[2] % 12) + (m[4].toUpperCase() === 'PM' ? 12 : 0)).padStart(2, '0')}:${m[3]} MT`);
  return mtWallToIso(s.trim());
}

// ---------- CSS (scoped strictly to #view-breadth + suppresses legacy rc2-regime / sections.js bars!) ----------
const BX_V3_CSS = `
/* Suppress legacy Regime / Event Odds / Futures / Econ Releases injected into #view-breadth by rc2-t3 / sections.js */
#view-breadth #r2Regime,
#view-breadth #breadthAsOf,
#view-breadth > .sk-secbar,
#view-breadth .sk-secbar {
  display: none !important;
}

#view-breadth {
  --ema-gold: #c98c32;
  --ema-border: #9e6c24;
  --bb-purple: #711e7f;
  --bb-purple-hi: #9d46ad;
  background: #0b0d10;
  color: #e6e8ec;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  -webkit-font-smoothing: antialiased;
}
#view-breadth * { box-sizing: border-box; }
#view-breadth .tabular { font-variant-numeric: tabular-nums; }
#view-breadth .pos { color: #5ea87e !important; }
#view-breadth .neg { color: #c46b72 !important; }
#view-breadth .warn { color: #c9b56c !important; }
#view-breadth .ema-c { color: var(--ema-gold) !important; }
#view-breadth .bb-c { color: var(--bb-purple-hi) !important; }
#view-breadth .mu { color: #9aa1a9; }
#view-breadth .mu2 { color: #8d949e; }

#view-breadth .bx3-wrap { width: 100%; padding: 8px 10px 28px; display: flex; flex-direction: column; gap: 12px; }
#view-breadth .bx3-sec { display: flex; flex-direction: column; gap: 9px; }
#view-breadth .bx3-sechd {
  display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 2px 2px 5px; border-bottom: 1px solid #222732;
}
#view-breadth .bx3-sechd h2 {
  margin: 0; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #ffffff;
}
#view-breadth .bx3-sechd h2 .num { color: var(--ema-gold); margin-right: 6px; }
#view-breadth .bx3-panel { background: #101318; border: 1px solid #242933; border-radius: 6px; padding: 10px 12px; }
#view-breadth .bx3-sub { background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 10px; }
#view-breadth .bx3-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
#view-breadth .bx3-hd .tt { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #e6e8ec; }
#view-breadth .bx3-hd .sr { font-size: 11px; color: #8d949e; }
#view-breadth .bx3-chip {
  all: unset; cursor: pointer; background: #15181e; border: 1px solid #2c313a; color: #cfd3d8;
  border-radius: 4px; padding: 3px 9px; font-size: 11.5px; font-weight: 500; white-space: nowrap;
}
#view-breadth .bx3-chip:hover { border-color: #4b525e; color: #fff; }
#view-breadth .bx3-chip.on { background: #232830; border-color: var(--ema-gold); color: #fff; font-weight: 600; }
#view-breadth .bx3-tag {
  display: inline-block; background: #1b1f26; border: 1px solid #2e343e; color: #aeb5bf;
  font-size: 10px; font-weight: 600; padding: 1px 5px; border-radius: 3px; line-height: 1.35;
}
#view-breadth .bx3-tag.stale { background: rgba(201,181,108,0.12); border-color: rgba(201,181,108,0.42); color: #d8c273; }
#view-breadth .bx3-tag.ext { background: rgba(201,140,50,0.16); border-color: rgba(201,140,50,0.5); color: var(--ema-gold); }

/* Persistent Top Pulse Tape */
#view-breadth .bx3-tape {
  display: flex; align-items: center; gap: 7px; padding: 6px 10px; overflow-x: auto; scrollbar-width: none;
}
#view-breadth .bx3-tape::-webkit-scrollbar { display: none; }
#view-breadth .bx3-ix {
  all: unset; cursor: pointer; display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 9px;
  background: #14171c; border: 1px solid #22262f; border-radius: 4px; white-space: nowrap; font-size: 12px;
}
#view-breadth .bx3-ix:hover { border-color: #4b525e; }
#view-breadth .bx3-ix.static { cursor: default; }
#view-breadth .bx3-ix.static:hover { border-color: #22262f; }
#view-breadth .bx3-ix b { color: #fff; }
#view-breadth .bx3-sep { width: 1px; height: 20px; background: #262c36; flex: 0 0 auto; }

/* Grids */
#view-breadth .g2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
#view-breadth .g3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
#view-breadth .g4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
#view-breadth .g5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
#view-breadth .g-flow { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 9px; }
#view-breadth .bx3-cell { background: #14171c; border: 1px solid #22262f; border-radius: 4px; padding: 7px 9px; }
#view-breadth .bx3-cell.ema-box { border-left: 2px solid var(--ema-border); }
#view-breadth .bx3-cell.bb-box { border-left: 2px solid var(--bb-purple); }
#view-breadth .bx3-cell .k { display: block; font-size: 10.5px; color: #8d949e; margin-bottom: 2px; }
#view-breadth .bx3-cell .v { font-size: 14px; font-weight: 700; color: #fff; }
#view-breadth .bx3-cell .s { display: block; font-size: 10.5px; color: #8d949e; margin-top: 2px; }

/* Sparkbar Cards */
#view-breadth .bx3-card {
  background: #12161c; border: 1px solid #222730; border-radius: 5px; padding: 9px 10px;
  display: flex; flex-direction: column; gap: 4px;
}
#view-breadth .bx3-card.ext { border-color: rgba(201,140,50,0.55); box-shadow: inset 0 2px 0 var(--ema-gold); }
#view-breadth .bx3-ch { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
#view-breadth .bx3-ch h3 { margin: 0; font-size: 12px; font-weight: 600; color: #e6e8ec; }
#view-breadth .bx3-cv { font-size: 14.5px; font-weight: 700; }
#view-breadth .bx3-cs { font-size: 11px; color: #8d949e; margin: 0; }
#view-breadth .bx3-plot { position: relative; height: var(--h, 66px); background: #090b0e; border: 1px solid #1b2028; border-radius: 3px; overflow: hidden; }
#view-breadth .bx3-plot svg { width: 100%; height: 100%; display: block; }
#view-breadth .bx3-px { display: flex; justify-content: space-between; font-size: 10px; color: #7e8691; margin-top: 1px; }
#view-breadth .bx3-cf { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 10.5px; color: #8d949e; padding-top: 3px; border-top: 1px solid #1c212a; }

/* Heatmap Tiles */
#view-breadth .bx3-hm { display: grid; grid-template-columns: repeat(auto-fill, minmax(146px, 1fr)); gap: 6px; }
#view-breadth .bx3-tile {
  padding: 8px 10px; border-radius: 5px; border: 1px solid rgba(255,255,255,0.08);
  cursor: pointer; display: flex; flex-direction: column; gap: 2px; transition: border-color 0.12s;
}
#view-breadth .bx3-tile:hover { border-color: #8d949e; }
#view-breadth .bx3-tile.sel { border-color: var(--ema-gold); box-shadow: 0 0 0 1px var(--ema-gold); }
#view-breadth .bx3-tile .tn { font-size: 11.5px; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#view-breadth .bx3-tile .tv { font-size: 15px; font-weight: 700; }
#view-breadth .bx3-tile .ts { font-size: 10.5px; color: #c4cbd4; }

/* Ranked Rows & Bars */
#view-breadth .bx3-row {
  display: grid; align-items: center; gap: 7px; padding: 5px 7px; border-radius: 4px;
  border-bottom: 1px solid #181c23; font-size: 12px; cursor: pointer;
}
#view-breadth .bx3-row:hover { background: rgba(255,255,255,0.045); }
#view-breadth .bx3-row.sel { background: rgba(201,140,50,0.12); box-shadow: inset 2px 0 0 var(--ema-gold); }
#view-breadth .bx3-btrk { position: relative; height: 9px; background: #181c24; border-radius: 2px; overflow: hidden; }
#view-breadth .bx3-btrk::after { content: ""; position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: #363e4a; }
#view-breadth .bx3-bfill { position: absolute; top: 1px; bottom: 1px; border-radius: 1px; }
#view-breadth .bx3-bfill.up { background: #5ea87e; }
#view-breadth .bx3-bfill.dn { background: #c46b72; }

/* Member Chips Drawer */
#view-breadth .bx3-drawer { background: #0d1015; border: 1px solid #2d3440; border-radius: 5px; padding: 9px 11px; margin-top: 8px; }
#view-breadth .bx3-mchips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
#view-breadth .bx3-mchip {
  all: unset; cursor: pointer; display: inline-flex; align-items: baseline; gap: 5px; padding: 3px 8px;
  background: #151920; border: 1px solid #29303b; border-radius: 4px; font-size: 11.5px; color: #e6e8ec;
}
#view-breadth .bx3-mchip:hover { border-color: var(--ema-gold); background: #1d222b; }
#view-breadth .bx3-mchip b { color: #fff; }

/* Compact Tables (Stockbee 10-day + After Similar Days) */
#view-breadth .bx3-tbl { width: 100%; border-collapse: collapse; font-size: 11.5px; }
#view-breadth .bx3-tbl th { text-align: right; font-size: 10.5px; text-transform: uppercase; color: #8d949e; padding: 5px 6px; border-bottom: 1px solid #262c36; font-weight: 600; }
#view-breadth .bx3-tbl th:first-child, #view-breadth .bx3-tbl td:first-child { text-align: left; }
#view-breadth .bx3-tbl td { text-align: right; padding: 5px 6px; border-bottom: 1px solid #1a1f27; color: #d8dce2; }

/* Quick Pop-Up Chart Modal right over Breadth */
#view-breadth .bx3-mbg {
  position: fixed; inset: 0; z-index: 95; background: rgba(4,6,9,0.78);
  display: flex; align-items: center; justify-content: center; padding: 18px;
}
#view-breadth .bx3-mbg[hidden] { display: none; }
#view-breadth .bx3-modal {
  width: min(1040px, 96vw); height: min(680px, 88vh); display: flex; flex-direction: column;
  background: #0f1217; border: 1px solid #343c48; border-radius: 8px;
  box-shadow: 0 24px 64px rgba(0,0,0,0.82); overflow: hidden;
}
#view-breadth .bx3-mhd {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 9px 14px; background: #141820; border-bottom: 1px solid #242a34; flex: 0 0 auto;
}
#view-breadth .bx3-mchart { flex: 1 1 0; min-height: 300px; background: #000; position: relative; }
#view-breadth .bx3-mchart .chart-line-sma200 { display: none; }
#view-breadth .bx3-mft {
  padding: 7px 14px; background: #101318; border-top: 1px solid #20252e;
  display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: #9aa1a9; flex: 0 0 auto;
}

@media (max-width: 1120px) {
  #view-breadth .g5, #view-breadth .g4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  #view-breadth .g3, #view-breadth .g2, #view-breadth .g-flow { grid-template-columns: 1fr; }
}
`;

// ---------- SVG Sparkbar Renderer ----------
function sparkBars(vals, dates = [], { ref = 0, down = null, h = 66, fmt = (v) => v.toFixed(1) } = {}) {
  const v = arr(vals).filter(fin);
  if (v.length < 2) return `<div class="bx3-plot" style="--h:${h}px;display:flex;align-items:center;justify-content:center;color:#7e8691;font-size:11px">No series</div>`;
  const n = v.length;
  const dn = Array.isArray(down) && down.length === n ? down : null;
  let lo, hi, r;
  if (dn) {
    const mx = Math.max(...v, ...dn.filter(fin)) || 1;
    lo = -mx * 1.06; hi = mx * 1.06; r = 0;
  } else {
    r = ref == null ? 0 : ref;
    lo = Math.min(...v, r); hi = Math.max(...v, r);
    const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  }
  const Y = (q) => ((hi - q) / (hi - lo)) * 100;
  let s = '';
  v.forEach((q, i) => {
    const x = (i + 0.14).toFixed(2);
    const when = dates[i] ? dmd(dates[i]) : `#${i + 1}`;
    if (dn) {
      const tt = `<title>${esc(when)}: ${esc(fmt(q))} up / ${esc(fmt(dn[i]))} dn</title>`;
      s += `<rect x="${x}" y="${Y(q).toFixed(2)}" width="0.72" height="${Math.max(0.6, Y(0) - Y(q)).toFixed(2)}" fill="${GRN}">${tt}</rect>`;
      s += `<rect x="${x}" y="${Y(0).toFixed(2)}" width="0.72" height="${Math.max(0.6, Y(-dn[i]) - Y(0)).toFixed(2)}" fill="${RED}">${tt}</rect>`;
    } else {
      const col = q > r ? GRN : q < r ? RED : GRY;
      const y0 = Y(r), y1 = Y(q);
      s += `<rect x="${x}" y="${Math.min(y0, y1).toFixed(2)}" width="0.72" height="${Math.max(0.8, Math.abs(y1 - y0)).toFixed(2)}" fill="${col}"><title>${esc(when)}: ${esc(fmt(q))}</title></rect>`;
    }
  });
  s += `<line x1="0" x2="${n}" y1="${Y(r).toFixed(2)}" y2="${Y(r).toFixed(2)}" stroke="${GOLD}" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`;
  const xRow = dates.length === n
    ? `<div class="bx3-px tabular"><span>${dmd(dates[0])}</span><span>${dmd(dates[Math.floor(n / 2)])}</span><span>${dmd(dates[n - 1])}</span></div>`
    : '';
  return `<div class="bx3-plot" style="--h:${h}px"><svg viewBox="0 0 ${n} 100" preserveAspectRatio="none">${s}</svg></div>${xRow}`;
}

function tileBg(v, maxV, isPct8 = false) {
  if (isPct8) {
    const d = (v - 50) / 50;
    const a = (Math.min(1, Math.abs(d)) * 0.28 + 0.06).toFixed(2);
    return d >= 0 ? `rgba(94,168,126,${a})` : `rgba(196,107,114,${a})`;
  }
  const a = (Math.min(1, Math.abs(v) / Math.max(1, maxV)) * 0.34 + 0.06).toFixed(2);
  return v >= 0 ? `rgba(94,168,126,${a})` : `rgba(196,107,114,${a})`;
}

// ---------- Data enrichment (Two-System SC vs ML/LC + Fresh Dec 18 member sync) ----------
function buildModel(D) {
  const bg = obj(D?.bg), inz = obj(D?.internals), ser = obj(D?.series), reg = obj(D?.regime);
  const mrmap = obj(D?.mrmap), themes = obj(D?.themes), enrich = obj(D?.enrich);

  const freshBy = new Map();
  const s15 = bg?.leaders?.stocks15 || bg?.leaders?.stocks || {};
  for (const list of [s15.up1, s15.dn1, s15.up5, s15.dn5]) {
    for (const r of arr(list)) {
      if (!r?.t) continue;
      freshBy.set(String(r.t).toUpperCase(), { c: r.c, d1: r.d1, d5: r.d5, x: r.x, fresh: true });
    }
  }
  for (const r of arr(enrich?.rows)) {
    const sym = String(r?.t || '').toUpperCase();
    if (!sym || freshBy.has(sym)) continue;
    freshBy.set(sym, { c: r.c, d1: r.d1, d5: r.d5, x: r.x8, fresh: true });
  }

  const mrRows = [];
  const mrBy = new Map();
  if (mrmap?.cols && mrmap?.rows) {
    const cols = mrmap.cols, bk = mrmap.buckets || ['MICRO', 'SMALL', 'MID', 'LARGE'];
    const secs = mrmap.sectors || [], inds = mrmap.industries || [];
    for (const r of mrmap.rows) {
      const o = {};
      cols.forEach((c, i) => { o[c] = r[i]; });
      o.bkt = bk[o.bkt] ?? String(o.bkt);
      o.secName = secs[o.sec] || null;
      o.indName = inds[o.ind] || null;
      o.isSC = o.bkt === 'MICRO' || o.bkt === 'SMALL' || (fin(o.cap) && o.cap < 2000);
      const fr = freshBy.get(o.t);
      if (fr) {
        if (fin(fr.c)) o.c = fr.c;
        if (fin(fr.d1)) o.d1 = fr.d1;
        if (fin(fr.d5)) o.d5 = fr.d5;
        if (fin(fr.x)) o.x = fr.x;
        o.fresh = true;
      }
      mrRows.push(o);
      mrBy.set(o.t, o);
    }
  }

  const calcSplit = (rows) => {
    const n = rows.length;
    if (!n) return { n: 0 };
    const med = (xs) => { const a = xs.filter(fin).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
    const above8 = rows.filter((r) => fin(r.x) && r.x > 0).length;
    const up1 = rows.filter((r) => fin(r.d1) && r.d1 > 0).length;
    const extUp2 = rows.filter((r) => fin(r.x) && r.x >= 2).length;
    const extDn2 = rows.filter((r) => fin(r.x) && r.x <= -2).length;
    const bbUp = rows.filter((r) => fin(r.z20) && r.z20 >= 2).length;
    const bbDn = rows.filter((r) => fin(r.z20) && r.z20 <= -2).length;
    const y2Hi = rows.filter((r) => fin(r.x) && fin(r.hi) && r.x >= r.hi).length;
    const y2Lo = rows.filter((r) => fin(r.x) && fin(r.lo) && r.x <= r.lo).length;
    return {
      n, above8Pct: (above8 / n) * 100, up1Pct: (up1 / n) * 100,
      extUp2, extDn2, bbUp, bbDn, y2Hi, y2Lo,
      medD1: med(rows.map((r) => r.d1)), medD5: med(rows.map((r) => r.d5)), medX: med(rows.map((r) => r.x)),
    };
  };

  const twoSys = {
    asof: bg?.as_of || mrmap?.asof || 'n/a',
    mrAsof: mrmap?.asof || null,
    sc: calcSplit(mrRows.filter((r) => r.isSC)),
    ml: calcSplit(mrRows.filter((r) => !r.isSC)),
    all: calcSplit(mrRows),
  };

  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const groupMembers = new Map();
  for (const th of arr(themes?.themes)) {
    const syms = arr(th.members).map((m) => {
      const sym = String(m.t || '').toUpperCase();
      const fr = freshBy.get(sym), mr = mrBy.get(sym);
      return { t: sym, c: fr?.c ?? mr?.c ?? m.c, d1: fr?.d1 ?? mr?.d1 ?? m.d1, d5: fr?.d5 ?? mr?.d5 ?? m.d5, x: fr?.x ?? mr?.x ?? m.x, fresh: !!(fr?.fresh) };
    }).sort((a, b) => (b.d5 ?? -999) - (a.d5 ?? -999));
    groupMembers.set(norm(th.name), syms);
  }
  for (const list of [s15.up1, s15.dn1, s15.up5, s15.dn5]) {
    for (const r of arr(list)) {
      if (!r?.t || r.tag_kind !== 'group' || !r.tag) continue;
      const k = norm(r.tag), sym = String(r.t).toUpperCase();
      if (!groupMembers.has(k)) groupMembers.set(k, []);
      const cur = groupMembers.get(k);
      const hit = cur.find((x) => x.t === sym);
      if (hit) { hit.c = r.c; hit.d1 = r.d1; hit.d5 = r.d5; hit.x = r.x; hit.fresh = true; }
      else cur.push({ t: sym, c: r.c, d1: r.d1, d5: r.d5, x: r.x, fresh: true });
      cur.sort((a, b) => (b.d5 ?? -999) - (a.d5 ?? -999));
    }
  }

  const membersOf = (name) => {
    const k = norm(name);
    if (groupMembers.has(k)) return groupMembers.get(k);
    for (const [gk, list] of groupMembers.entries()) if (gk.includes(k) || k.includes(gk)) return list;
    return mrRows
      .filter((r) => r.secName && (norm(r.secName).includes(k) || k.includes(norm(r.secName))))
      .sort((a, b) => (b.d5 ?? -999) - (a.d5 ?? -999))
      .slice(0, 20)
      .map((r) => ({ t: r.t, c: r.c, d1: r.d1, d5: r.d5, x: r.x, fresh: !!r.fresh }));
  };

  const fgComp = (id) => arr(inz?.feargreed?.components).find((c) => c?.id === id) || null;
  const fgTile = (id) => obj(ser?.tiles?.[id]);
  const mm = obj(ser?.market_monitor);
  const mmRow = obj(arr(mm?.rows)[0]);
  const idx = arr(bg?.tape?.indexes);
  const spy = idx.find((x) => x.t === 'SPY') || null;
  const iwm = idx.find((x) => x.t === 'IWM') || null;

  return { raw: D, bg, inz, ser, reg, mrmap, mrBy, freshBy, twoSys, membersOf, fgComp, fgTile, mm, mmRow, idx, spy, iwm };
}

// ---------- Persistent Top Strip ----------
function renderTopTape(M) {
  const vix = M.fgComp('vix'), vix3 = M.fgComp('vix_over_vix3m');
  const iwmVsSpy = M.iwm && M.spy ? M.iwm.d5 - M.spy.d5 : null;
  const sc = M.twoSys.sc, ml = M.twoSys.ml;
  return `<div class="bx3-panel bx3-tape tabular">
    ${M.idx.map((m) => `<button type="button" class="bx3-ix" data-bx-sym="${esc(m.t)}" title="Click to chart ${esc(m.t)}">
      <b>${esc(m.t)}</b><span class="${ud(m.d1)}">${sg(m.d1, 1)}</span>
      <span class="mu2" style="font-size:11px">5d <span class="${ud(m.d5)}">${sg(m.d5, 1)}</span> · <span class="ema-c">${sg(m.x, 1, '×')}</span></span>
    </button>`).join('')}
    <div class="bx3-sep"></div>
    <div class="bx3-ix static"><b>IWM vs SPY</b><span class="${ud(iwmVsSpy)}">${sg(iwmVsSpy, 1)} 5d</span></div>
    <div class="bx3-ix static"><b>VIX</b><span>${vix ? vix.value.toFixed(2) : 'n/a'}</span><span class="mu2" style="font-size:11px">VIX/3M <b class="${vix3?.value >= 1 ? 'neg' : 'pos'}">${vix3 ? vix3.value.toFixed(2) + '×' : 'n/a'}</b></span></div>
    <div class="bx3-sep"></div>
    <div class="bx3-ix static"><b>SC &gt;8E</b><span class="${sc.above8Pct >= 50 ? 'pos' : 'neg'}">${fin(sc.above8Pct) ? sc.above8Pct.toFixed(1) + '%' : 'n/a'}</span><span class="mu2" style="font-size:11px">${sc.extUp2 ?? 0}↑/${sc.extDn2 ?? 0}↓ ≥2ATR</span></div>
    <div class="bx3-ix static"><b>ML/LC &gt;8E</b><span class="${ml.above8Pct >= 50 ? 'pos' : 'neg'}">${fin(ml.above8Pct) ? ml.above8Pct.toFixed(1) + '%' : 'n/a'}</span><span class="mu2" style="font-size:11px">${ml.extUp2 ?? 0}↑/${ml.extDn2 ?? 0}↓ ≥2ATR</span></div>
    <span class="mu2" style="margin-left:auto;font-size:11px;white-space:nowrap">Session ${esc(dshort(M.twoSys.asof))} · Click any ticker for pop-up chart</span>
  </div>`;
}

function renderMemberDrawer(M, title) {
  if (!title) return '';
  const members = M.membersOf(title);
  const gObj = arr(M.bg?.groups).find((g) => g.group === title);
  const fmtCap = (b) => (!fin(b) || b <= 0 ? '—' : b >= 1000 ? `$${(b / 1000).toFixed(2)}T` : b >= 100 ? `$${Math.round(b)}B` : `$${b.toFixed(1)}B`);
  const fmtFlow = (b) => (!fin(b) ? '—' : `${b > 0.04 ? '+' : b < -0.04 ? MINUS : ''}${Math.abs(b) >= 1000 ? '$' + (Math.abs(b) / 1000).toFixed(2) + 'T' : Math.abs(b) >= 100 ? '$' + Math.round(Math.abs(b)) + 'B' : '$' + Math.abs(b).toFixed(1) + 'B'}`);
  const capMeta = gObj && fin(gObj.cap_b)
    ? ` · Cap ${fmtCap(gObj.cap_b)} · $Vol ${fmtCap(gObj.dv_b)}/d · 5d Flow ${fmtFlow(gObj.flow5_b)}`
    : '';
  const anyStale = members.some((m) => !m.fresh);
  const note = anyStale && M.twoSys.mrAsof && M.twoSys.mrAsof < M.twoSys.asof
    ? `Fresh ${dmd(M.twoSys.asof)} leaders + ${dmd(M.twoSys.mrAsof)} mrmap peers · click any ticker to chart`
    : 'Click any ticker for instant pop-up chart';
  return `<div class="bx3-drawer">
    <div class="bx3-hd" style="margin-bottom:4px">
      <span class="tt ema-c">${esc(gname(title))} (${members.length} names)${esc(capMeta)}</span>
      <span class="sr">${esc(note)}</span>
    </div>
    <div class="bx3-mchips tabular">
      ${members.slice(0, 24).map((m) => `<button type="button" class="bx3-mchip" data-bx-sym="${esc(m.t)}" title="Pop-up chart ${esc(m.t)}">
        <b>${esc(m.t)}</b>
        <span class="${ud(m.d5)}">${sg(m.d5, 1)}</span>
        <span class="ema-c" style="font-size:10.5px">${sg(m.x, 1, '×')}</span>
      </button>`).join('') || '<span class="mu2">No mapped members.</span>'}
    </div>
  </div>`;
}

// ---------- SECTION 1: Pulse & Breadth (ALWAYS VISIBLE) ----------
function renderPulseSec(M) {
  const bRows = arr(M.bg?.breadth).slice(-60);
  const a8 = bRows.filter((r) => fin(r.above8));
  const a20 = bRows.filter((r) => fin(r.above20));
  const uv = bRows.filter((r) => fin(r.upvol));
  const ad = bRows.filter((r) => fin(r.adv) && fin(r.dec));
  const nh = arr(M.inz?.breadth?.rows).find((x) => x?.id === 'new_52w_highs');
  const nl = arr(M.inz?.breadth?.rows).find((x) => x?.id === 'new_52w_lows');
  const p50 = arr(M.inz?.breadth?.rows).find((x) => x?.id === 'pct_above_50dma');
  const p200 = arr(M.inz?.breadth?.rows).find((x) => x?.id === 'pct_above_200dma');
  const vix = M.fgComp('vix'), vix3 = M.fgComp('vix_over_vix3m'), pc = M.fgComp('cboe_put_call_equity');
  const vixT = M.fgTile('vix_over_vix3m'), pcT = M.fgTile('cboe_put_call_equity');
  const spyV50 = M.reg?.spy?.v50;
  const mm = M.mm, mmR = M.mmRow;
  const asof = M.twoSys.asof;
  const dtTag = (dt) => (!dt ? 'n/a' : dt < asof ? `<span class="bx3-tag stale">${esc(dt)}</span>` : esc(dt));

  const bookCard = (title, sub, s, cls) => {
    const extPct = s.n ? (((s.extUp2 + s.extDn2) / s.n) * 100).toFixed(1) : '0.0';
    return `<div class="bx3-sub tabular" style="display:flex;flex-direction:column;gap:7px">
      <div class="bx3-hd" style="margin:0"><span class="tt ${cls}">${title}</span><span class="bx3-tag">${s.n} stocks · ${sub}</span></div>
      <div class="g3">
        <div class="bx3-cell ema-box"><span class="k">Above 8 EMA</span><span class="v ${s.above8Pct >= 50 ? 'pos' : 'neg'}">${fin(s.above8Pct) ? s.above8Pct.toFixed(1) + '%' : 'n/a'}</span><span class="s">Up 1d: ${fin(s.up1Pct) ? s.up1Pct.toFixed(0) + '%' : 'n/a'}</span></div>
        <div class="bx3-cell ema-box"><span class="k">≥ ±2 ATR (8E)</span><span class="v ema-c">${s.extUp2 ?? 0}↑ / ${s.extDn2 ?? 0}↓</span><span class="s">${extPct}% stretched</span></div>
        <div class="bx3-cell bb-box"><span class="k">Outside BB (20,2)</span><span class="v bb-c">${s.bbUp ?? 0}↑ / ${s.bbDn ?? 0}↓</span><span class="s">2y Ext: ${s.y2Hi ?? 0}↑ / ${s.y2Lo ?? 0}↓</span></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11.5px;color:#cfd3d8">
        <span>Med 1d: <b class="${ud(s.medD1)}">${sg(s.medD1, 2)}</b></span>
        <span>Med 5d: <b class="${ud(s.medD5)}">${sg(s.medD5, 2)}</b></span>
        <span>Med 8EMA×ATR: <b class="ema-c">${sg(s.medX, 2, '×')}</b></span>
      </div>
    </div>`;
  };

  const fuelCard = (title, valHtml, sub, plot, pctl, dt) => `<div class="bx3-card ${fin(pctl) && (pctl <= 10 || pctl >= 90) ? 'ext' : ''}">
    <div class="bx3-ch"><h3>${title}</h3><span class="bx3-cv tabular">${valHtml}</span></div>
    <p class="bx3-cs">${sub}</p>
    ${plot}
    <div class="bx3-cf tabular"><span>${fin(pctl) ? '2y Pctl: <b>' + pctl.toFixed(0) + '%</b>' : '60-session'}</span><span>${dtTag(dt)}</span></div>
  </div>`;

  const last8 = a8.at(-1), last20 = a20.at(-1), lastUv = uv.at(-1), lastAd = ad.at(-1);
  return `<section class="bx3-sec">
    <div class="bx3-sechd">
      <h2><span class="num">02</span>Pulse &amp; Breadth</h2>
      <span class="mu2" style="font-size:11.5px">Two-System SC vs ML/LC split · 5 Mean-Reversion Fuel gauges · MA &amp; Internals ladder</span>
    </div>
    <div class="bx3-panel">
      <div class="bx3-hd"><span class="tt">Two-System Breadth Split (SC vs ML/LC)</span><span class="sr">${M.twoSys.all.n.toLocaleString()} R3000 stocks · mrmap ${esc(M.twoSys.mrAsof || asof)}</span></div>
      <div class="g2">
        ${bookCard('Small Cap System (SC)', '< $2B', M.twoSys.sc, 'ema-c')}
        ${bookCard('Mid & Large Cap System (ML/LC)', '≥ $2B', M.twoSys.ml, 'bb-c')}
      </div>
    </div>
    <div class="bx3-panel">
      <div class="bx3-hd"><span class="tt">Mean-Reversion Fuel &amp; Extreme Gauges</span><span class="sr">Gold top bar = 2-yr extreme (≤10th or ≥90th pctl) · amber date = behind session</span></div>
      <div class="g5">
        ${fuelCard('Above 8 EMA', `<span class="${last8?.above8 >= 50 ? 'pos' : 'neg'}">${last8?.above8?.toFixed(1) ?? 'n/a'}%</span>`, 'R3000 fast breadth · ref 50%', sparkBars(a8.map((r) => r.above8), a8.map((r) => r.date), { ref: 50 }), null, last8?.date)}
        ${fuelCard('±2 ATR Stretch', `<span class="pos">${mmR?.ext_above2_pct?.toFixed(1) ?? 'n/a'}%</span> / <span class="neg">${mmR?.ext_below2_pct?.toFixed(1) ?? 'n/a'}%</span>`, 'Stretched ≥2 ATR off 8E', sparkBars(arr(mm?.series60?.ext_above2_pct).map((x) => x.value), arr(mm?.series60?.ext_above2_pct).map((x) => x.date), { down: arr(mm?.series60?.ext_below2_pct).map((x) => x.value) }), mmR?.pct?.ext_below2_pct, mmR?.date)}
        ${fuelCard('VIX / VIX3M', `<span class="${vix3?.value >= 1 ? 'neg' : 'pos'}">${vix3?.value?.toFixed(2) ?? 'n/a'}×</span>`, `VIX ${vix?.value?.toFixed(2) ?? 'n/a'} · >1.0 = panic`, sparkBars(arr(vixT?.spark).map((x) => x.value), arr(vixT?.spark).map((x) => x.date), { ref: 1 }), vix3?.percentile_pct, vix3?.as_of)}
        ${fuelCard('Equity Put / Call', `<span>${pc?.value?.toFixed(2) ?? 'n/a'}×</span>`, 'Cboe equity P/C', sparkBars(arr(pcT?.spark).map((x) => x.value), arr(pcT?.spark).map((x) => x.date), { ref: pc?.window_median ?? 0.6 }), pc?.percentile_pct, pc?.as_of)}
        ${fuelCard('SPY vs 50-Day', `<span class="${ud(spyV50?.v)}">${sg(spyV50?.v, 1)}</span>`, 'Market momentum · ref 0%', sparkBars(arr(spyV50?.spark), [], { ref: 0 }), spyV50?.p, M.reg?.as_of)}
      </div>
    </div>
    <div class="bx3-panel">
      <div class="bx3-hd"><span class="tt">Moving-Average Ladder &amp; Core Internals</span><span class="sr">60-session bars · zero duplicates</span></div>
      <div class="g4">
        ${fuelCard('Above 20-Day MA', `<span class="${last20?.above20 >= 50 ? 'pos' : 'neg'}">${last20?.above20?.toFixed(1) ?? 'n/a'}%</span>`, 'Short-term trend breadth', sparkBars(a20.map((r) => r.above20), a20.map((r) => r.date), { ref: 50 }), null, last20?.date)}
        ${fuelCard('Above 40-Day (T2108)', `<span class="${mmR?.t2108 >= 50 ? 'pos' : 'neg'}">${mmR?.t2108 ?? 'n/a'}%</span>`, 'Stockbee T2108', sparkBars(arr(mm?.series60?.t2108).map((x) => x.value), arr(mm?.series60?.t2108).map((x) => x.date), { ref: 50 }), mm?.history_stats?.t2108?.pct_latest, mmR?.date)}
        ${fuelCard('Above 50-Day MA', `<span class="${p50?.value >= 50 ? 'pos' : 'neg'}">${p50?.value?.toFixed(1) ?? 'n/a'}%</span>`, 'Intermediate trend', sparkBars(arr(p50?.spark).map((x) => x.value), arr(p50?.spark).map((x) => x.date), { ref: 50 }), p50?.percentile_pct, p50?.as_of)}
        ${fuelCard('Above 200-Day MA', `<span class="${p200?.value >= 50 ? 'pos' : 'neg'}">${p200?.value?.toFixed(1) ?? 'n/a'}%</span>`, 'Long-term structural trend', sparkBars(arr(p200?.spark).map((x) => x.value), arr(p200?.spark).map((x) => x.date), { ref: 50 }), p200?.percentile_pct, p200?.as_of)}
        ${fuelCard('Up Volume Share', `<span class="${lastUv?.upvol >= 50 ? 'pos' : 'neg'}">${lastUv?.upvol?.toFixed(1) ?? 'n/a'}%</span>`, '$ volume in rising stocks', sparkBars(uv.map((r) => r.upvol), uv.map((r) => r.date), { ref: 50 }), null, lastUv?.date)}
        ${fuelCard('52-Wk Highs vs Lows', `<span class="pos">${nh?.value ?? 'n/a'}</span> / <span class="neg">${nl?.value ?? 'n/a'}</span>`, `Net ${sg((nh?.value ?? 0) - (nl?.value ?? 0), 0, '')} stocks`, sparkBars(arr(nh?.spark).map((x) => x.value), arr(nh?.spark).map((x) => x.date), { down: arr(nl?.spark).map((x) => x.value) }), M.fgComp('new_52w_highs_minus_lows')?.percentile_pct, nh?.as_of)}
        ${fuelCard('Advancers − Decliners', `<span class="${ud((lastAd?.adv ?? 0) - (lastAd?.dec ?? 0))}">${sg((lastAd?.adv ?? 0) - (lastAd?.dec ?? 0), 0, '')}</span>`, `${lastAd?.adv ?? 0} up / ${lastAd?.dec ?? 0} down`, sparkBars(ad.map((r) => r.adv - r.dec), ad.map((r) => r.date), { ref: 0 }), null, lastAd?.date)}
        ${fuelCard('Up / Down 4% Movers', `<span class="pos">${mmR?.up4 ?? 'n/a'}</span> / <span class="neg">${mmR?.down4 ?? 'n/a'}</span>`, `10d ratio: ${mmR?.ratio10?.toFixed(2) ?? 'n/a'}×`, sparkBars(arr(mm?.series60?.up4).map((x) => x.value), arr(mm?.series60?.up4).map((x) => x.date), { down: arr(mm?.series60?.down4).map((x) => x.value) }), mm?.history_stats?.ratio10?.pct_latest, mmR?.date)}
      </div>
    </div>
  </section>`;
}

// ---------- SECTION 2: Money Flow & 25 Groups (ALWAYS VISIBLE) ----------
function renderFlowSec(M, ST) {
  const sEtfs = [...arr(M.bg?.leaders?.sector_etfs)].sort((a, b) => (b.d5 ?? -999) - (a.d5 ?? -999));
  const sMax = Math.max(1, ...sEtfs.map((e) => Math.abs(e.d5 || 0)));
  const groups = [...arr(M.bg?.groups)];
  const hmSorted = [...groups].sort((a, b) => (b[ST.hmMetric] ?? -999) - (a[ST.hmMetric] ?? -999));
  const hmMax = Math.max(1, ...hmSorted.map((g) => Math.abs(g[ST.hmMetric] || 0)));
  const rankSorted = [...groups].sort((a, b) => (b[ST.grpWin] ?? -999) - (a[ST.grpWin] ?? -999));
  const rkMax = Math.max(0.1, ...rankSorted.map((g) => Math.abs(g[ST.grpWin] || 0)));

  const qUU = groups.filter((g) => g.d1_med > 0 && g.d5_med > 0).sort((a, b) => b.d5_med - a.d5_med);
  const qDU = groups.filter((g) => g.d1_med < 0 && g.d5_med > 0).sort((a, b) => b.d5_med - a.d5_med);
  const qUD = groups.filter((g) => g.d1_med > 0 && g.d5_med < 0).sort((a, b) => a.d5_med - b.d5_med);
  const qDD = groups.filter((g) => g.d1_med < 0 && g.d5_med < 0).sort((a, b) => a.d5_med - b.d5_med);
  const quad = (title, cls, list) => `<div class="bx3-sub">
    <div class="bx3-hd" style="margin-bottom:6px"><span class="tt ${cls}">${title}</span><span class="bx3-tag">${list.length}</span></div>
    <div class="tabular">${list.length ? list.map((g) => `<div class="bx3-row ${ST.selGrp === g.group ? 'sel' : ''}" data-bx-grp="${esc(g.group)}" style="grid-template-columns:1fr auto auto">
      <span style="color:#e6e8ec;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(gname(g.group))}</span>
      <span class="${ud(g.d1_med)}" style="font-size:11px">${sg(g.d1_med, 1)}</span>
      <b class="${ud(g.d5_med)}" style="font-size:11.5px">${sg(g.d5_med, 1)}</b>
    </div>`).join('') : '<span class="mu2" style="font-size:11.5px">None today</span>'}</div>
  </div>`;

  return `<section class="bx3-sec">
    <div class="bx3-sechd">
      <h2><span class="num">01</span>Money Flow &amp; 25 Tracked Groups</h2>
      <span class="mu2" style="font-size:11.5px">Click any sector or group tile to inspect its members · click any ticker to pop up its chart</span>
    </div>

    <div class="bx3-panel">
      <div class="bx3-hd"><span class="tt">11 GICS Sectors · 5-Day Money Flow</span><span class="sr">Click tile for members · ↗ charts the ETF</span></div>
      <div class="bx3-hm tabular" style="grid-template-columns:repeat(auto-fill,minmax(136px,1fr))">
        ${sEtfs.map((e) => `<div class="bx3-tile ${ST.selGrp === e.name ? 'sel' : ''}" data-bx-grp="${esc(e.name)}" style="background:${tileBg(e.d5, sMax)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
            <span class="tn">${esc(e.t)} · ${esc(e.name)}</span>
            <button type="button" class="bx3-tag" data-bx-sym="${esc(e.t)}" title="Chart ${esc(e.t)}" style="cursor:pointer">↗</button>
          </div>
          <div class="tv ${ud(e.d5)}">${sg(e.d5, 1)}</div>
          <div class="ts">1d ${sg(e.d1, 1)} · <span class="ema-c">${sg(e.x, 1, '×')}</span></div>
        </div>`).join('')}
      </div>
    </div>

    <div class="g-flow">
      <div class="bx3-panel">
        <div class="bx3-hd">
          <span class="tt">25 Tracked Thematic Groups · Rotation Heatmap</span>
          <div style="display:flex;gap:4px">
            <button type="button" class="bx3-chip ${ST.hmMetric === 'd1_med' ? 'on' : ''}" data-hm="d1_med">1-Day %</button>
            <button type="button" class="bx3-chip ${ST.hmMetric === 'd5_med' ? 'on' : ''}" data-hm="d5_med">5-Day %</button>
            <button type="button" class="bx3-chip ${ST.hmMetric === 'above8_pct' ? 'on' : ''}" data-hm="above8_pct">% &gt; 8 EMA</button>
          </div>
        </div>
        <div class="bx3-hm tabular">
          ${hmSorted.map((g) => {
            const v = g[ST.hmMetric] ?? 0, is8 = ST.hmMetric === 'above8_pct';
            return `<div class="bx3-tile ${ST.selGrp === g.group ? 'sel' : ''}" data-bx-grp="${esc(g.group)}" style="background:${tileBg(v, hmMax, is8)}">
              <div class="tn" title="${esc(gname(g.group))}">${esc(gname(g.group))}</div>
              <div class="tv ${is8 ? (v >= 50 ? 'pos' : 'neg') : ud(v)}">${is8 ? Math.round(v) + '%' : sg(v, 1)}</div>
              <div class="ts">1d ${sg(g.d1_med, 1)} · 5d ${sg(g.d5_med, 1)} · ${Math.round(g.above8_pct)}% &gt;8E</div>
            </div>`;
          }).join('')}
        </div>
        ${renderMemberDrawer(M, ST.selGrp)}
      </div>

      <div class="bx3-panel" style="display:flex;flex-direction:column">
        <div class="bx3-hd">
          <span class="tt">Where Money Is Going · Ranked 25</span>
          <div style="display:flex;gap:4px">
            <button type="button" class="bx3-chip ${ST.grpWin === 'd1_med' ? 'on' : ''}" data-gwin="d1_med">Today</button>
            <button type="button" class="bx3-chip ${ST.grpWin === 'd5_med' ? 'on' : ''}" data-gwin="d5_med">5-Day</button>
            <button type="button" class="bx3-chip ${ST.grpWin === 'flow5_b' ? 'on' : ''}" data-gwin="flow5_b">$ Flow</button>
          </div>
        </div>
        <div class="tabular" style="flex:1 1 auto;overflow:auto;max-height:600px">
          <div class="bx3-row" style="grid-template-columns:20px minmax(0,1fr) 68px 50px 54px 52px 58px;font-size:10px;color:#8d949e;text-transform:uppercase;letter-spacing:0.03em;border-bottom:1px solid #262c37;cursor:default">
            <span>#</span><span>Group</span><span></span><span style="text-align:right">${ST.grpWin === 'd1_med' ? '1d %' : '5d %'}</span><span style="text-align:right" title="Combined market cap of tracked group members">Cap</span><span style="text-align:right" title="20-day average daily dollar volume">$/Day</span><span style="text-align:right" title="Estimated net dollars moved over window">$ Flow</span>
          </div>
          ${rankSorted.map((g, i) => {
            const isFlow = ST.grpWin === 'flow5_b';
            const v = g[ST.grpWin] || 0, w = Math.min(50, (Math.abs(v) / rkMax) * 50);
            const pctVal = ST.grpWin === 'd1_med' ? g.d1_med : g.d5_med;
            const flVal = ST.grpWin === 'd1_med' ? g.flow1_b : g.flow5_b;
            const fmtCap = (b) => (!fin(b) || b <= 0 ? '—' : b >= 1000 ? `$${(b / 1000).toFixed(1)}T` : b >= 100 ? `$${Math.round(b)}B` : `$${b.toFixed(0)}B`);
            const fmtDv = (b) => (!fin(b) || b <= 0 ? '—' : b >= 100 ? `$${Math.round(b)}B` : `$${b.toFixed(1)}B`);
            const fmtFl = (b) => (!fin(b) ? '—' : `${b > 0.04 ? '+' : b < -0.04 ? MINUS : ''}${Math.abs(b) >= 1000 ? '$' + (Math.abs(b) / 1000).toFixed(1) + 'T' : Math.abs(b) >= 100 ? '$' + Math.round(Math.abs(b)) + 'B' : '$' + Math.abs(b).toFixed(1) + 'B'}`);
            return `<div class="bx3-row ${ST.selGrp === g.group ? 'sel' : ''}" data-bx-grp="${esc(g.group)}" style="grid-template-columns:20px minmax(0,1fr) 68px 50px 54px 52px 58px">
              <span class="mu2">${i + 1}</span>
              <span style="color:#e6e8ec;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(gname(g.group))}">${esc(gname(g.group))}</span>
              <div class="bx3-btrk"><div class="bx3-bfill ${v >= 0 ? 'up' : 'dn'}" style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${w.toFixed(1)}%"></div></div>
              <b class="${ud(pctVal)}" style="text-align:right">${sg(pctVal, 1)}</b>
              <span class="mu" style="text-align:right;font-size:11px">${fmtCap(g.cap_b)}</span>
              <span class="mu2" style="text-align:right;font-size:11px">${fmtDv(g.dv_b)}</span>
              <b class="${ud(flVal)}" style="text-align:right;font-size:11px;${isFlow ? 'color:#fff' : ''}">${fmtFl(flVal)}</b>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="bx3-panel">
      <div class="bx3-hd"><span class="tt">4-Quadrant Rotation · 25 Tracked Groups</span><span class="sr">Trend Leaders vs Pullbacks vs Bounces vs Breakdowns (1d · 5d)</span></div>
      <div class="g4">
        ${quad('Trend Leaders (Up 1d &amp; 5d)', 'pos', qUU)}
        ${quad('Pullback / Fading (Dn 1d, Up 5d)', 'warn', qDU)}
        ${quad('Bounce / Turning (Up 1d, Dn 5d)', 'ema-c', qUD)}
        ${quad('Breakdown / Bleed (Dn 1d &amp; 5d)', 'neg', qDD)}
      </div>
    </div>
  </section>`;
}

// ---------- SECTION 3: Fear, Vol & Credit + Compact Stockbee Tape (ALWAYS VISIBLE) ----------
function renderFearSec(M) {
  const specs = [
    ['vix', 'VIX (30-Day Implied Vol)', (v) => v.toFixed(2) + ' pts', null],
    ['vix_over_vix3m', 'VIX / VIX3M (>1.00× = Near-Term Fear)', (v) => v.toFixed(3) + '×', 1.0],
    ['cboe_put_call_equity', 'Cboe Equity Put / Call', (v) => v.toFixed(2) + '×', null],
    ['cboe_put_call_index', 'Cboe Index Put / Call', (v) => v.toFixed(2) + '×', null],
    ['hyg_ief_ratio_change_20d', 'Junk Bond Demand (HYG/IEF 20d)', (v) => sg(v, 2), 0],
    ['spy_tlt_20d_return_spread', 'Safe Haven Demand (SPY − TLT 20d)', (v) => sg(v, 2, ' pts'), 0],
  ];
  const mmRows = arr(M.mm?.rows).slice(0, 10);
  const mmTbl = mmRows.length ? `<table class="bx3-tbl tabular">
    <thead><tr><th>Date</th><th>Up 4%</th><th>Dn 4%</th><th>5d Rat</th><th>10d Rat</th><th>T2108</th><th>≥+2ATR</th><th>≤−2ATR</th></tr></thead>
    <tbody>${mmRows.map((r) => `<tr>
      <td class="mu">${esc(r.date)}</td>
      <td class="pos">${r.up4 ?? '—'}</td>
      <td class="neg">${r.down4 ?? '—'}</td>
      <td>${fin(r.ratio5) ? r.ratio5.toFixed(2) + '×' : '—'}</td>
      <td>${fin(r.ratio10) ? r.ratio10.toFixed(2) + '×' : '—'}</td>
      <td class="${r.t2108 >= 50 ? 'pos' : 'neg'}">${fin(r.t2108) ? r.t2108 + '%' : '—'}</td>
      <td class="pos">${fin(r.ext_above2_pct) ? r.ext_above2_pct.toFixed(1) + '%' : '—'}</td>
      <td class="neg">${fin(r.ext_below2_pct) ? r.ext_below2_pct.toFixed(1) + '%' : '—'}</td>
    </tr>`).join('')}</tbody>
  </table>` : '<div class="mu2">Market Monitor unavailable.</div>';

  // Forward returns after similar extreme breadth days (descriptive MR lens)
  const fwd = arr(M.mm?.forward_after_similar || M.mm?.forward || []);
  const fwdBox = fwd.length ? `<table class="bx3-tbl tabular">
    <thead><tr><th>Measure (20-pt band)</th><th>n</th><th>SPY 5d</th><th>IWM 5d</th><th>SPY 10d</th><th>IWM 10d</th></tr></thead>
    <tbody>${fwd.slice(0, 8).map((f) => `<tr>
      <td class="mu">${esc(f.label || f.metric || '—')}</td>
      <td>${f.n ?? '—'}</td>
      <td class="${ud(f.spy_5d)}">${sg(f.spy_5d, 1)}</td>
      <td class="${ud(f.iwm_5d)}">${sg(f.iwm_5d, 1)}</td>
      <td class="${ud(f.spy_10d)}">${sg(f.spy_10d, 1)}</td>
      <td class="${ud(f.iwm_10d)}">${sg(f.iwm_10d, 1)}</td>
    </tr>`).join('')}</tbody>
  </table>` : `<div class="bx3-sub" style="font-size:12px;color:#aeb5bf;line-height:1.5">
    <div><b>VIX9D / VIX:</b> ${M.fgComp('vix9d_over_vix') ? M.fgComp('vix9d_over_vix').value.toFixed(2) + '× (Pctl ' + M.fgComp('vix9d_over_vix').percentile_pct.toFixed(0) + '%)' : 'n/a'}</div>
    <div><b>Total Put / Call:</b> ${M.fgComp('cboe_put_call_total') ? M.fgComp('cboe_put_call_total').value.toFixed(2) + '× (Pctl ' + M.fgComp('cboe_put_call_total').percentile_pct.toFixed(0) + '%)' : 'n/a'}</div>
    <div><b>HYG / IEF Ratio:</b> ${M.fgComp('hyg_ief_ratio') ? M.fgComp('hyg_ief_ratio').value.toFixed(4) + ' (Pctl ' + M.fgComp('hyg_ief_ratio').percentile_pct.toFixed(0) + '%)' : 'n/a'}</div>
    <div><b>LQD / IEF (IG Credit):</b> ${M.fgComp('lqd_ief_ratio') ? M.fgComp('lqd_ief_ratio').value.toFixed(4) + ' (Pctl ' + M.fgComp('lqd_ief_ratio').percentile_pct.toFixed(0) + '%)' : 'n/a'}</div>
  </div>`;

  return `<section class="bx3-sec">
    <div class="bx3-sechd">
      <h2><span class="num">03</span>Fear, Volatility &amp; Credit</h2>
      <span class="mu2" style="font-size:11.5px">Raw volatility, options skew &amp; credit spreads (zero composite scores · zero futures/COT clutter)</span>
    </div>
    <div class="bx3-panel">
      <div class="g3 tabular">
        ${specs.map(([id, lbl, fn, ref]) => {
          const c = M.fgComp(id), t = M.fgTile(id);
          const ext = c && (c.percentile_pct <= 10 || c.percentile_pct >= 90);
          return `<div class="bx3-card ${ext ? 'ext' : ''}">
            <div class="bx3-ch"><h3>${lbl}</h3><span class="bx3-cv">${c ? fn(c.value) : 'n/a'}</span></div>
            ${sparkBars(arr(t?.spark).map((x) => x.value), arr(t?.spark).map((x) => x.date), { ref: ref ?? c?.window_median ?? 0, h: 72 })}
            <div class="bx3-cf"><span>2-yr Pctl: <b>${c?.percentile_pct?.toFixed(1) ?? 'n/a'}%</b></span><span>as of ${esc(c?.as_of || 'n/a')}</span></div>
          </div>`;
        }).join('')}
      </div>
    </div>
    <div class="g2">
      <div class="bx3-panel">
        <div class="bx3-hd"><span class="tt">Stockbee Market Monitor (Last 10 Sessions)</span><span class="bx3-tag stale">${esc(M.mmRow?.date || 'n/a')}</span></div>
        ${mmTbl}
      </div>
      <div class="bx3-panel">
        <div class="bx3-hd"><span class="tt">Extra Volatility &amp; Credit Context</span><span class="sr">Raw 2-yr percentiles</span></div>
        ${fwdBox}
      </div>
    </div>
  </section>`;
}

// ---------- SECTION 4: ETFs & Stock Leaders (ALWAYS VISIBLE) ----------
function renderLeadersSec(M, ST) {
  const sEtfs = [...arr(M.bg?.leaders?.sector_etfs)].sort((a, b) => (b.d5 ?? -999) - (a.d5 ?? -999));
  const iEtfs = [...arr(M.bg?.leaders?.industry_etfs)].sort((a, b) => (b.d5 ?? -999) - (a.d5 ?? -999));
  const stks = M.bg?.leaders?.stocks15 || M.bg?.leaders?.stocks || {};
  const upS = ST.stkWin === 'd1' ? arr(stks.up1) : arr(stks.up5);
  const dnS = ST.stkWin === 'd1' ? arr(stks.dn1) : arr(stks.dn5);
  const k = ST.stkWin;

  return `<section class="bx3-sec">
    <div class="bx3-sechd">
      <h2><span class="num">04</span>ETFs &amp; Stock Leaders</h2>
      <span class="mu2" style="font-size:11.5px">Click any ETF or stock row for an instant pop-up chart</span>
    </div>
    <div class="g3 tabular">
      <div class="bx3-panel">
        <div class="bx3-hd"><span class="tt">11 Sector ETFs (5-Day)</span><span class="sr">5d · 8EMA×ATR</span></div>
        ${sEtfs.map((e) => `<div class="bx3-row" data-bx-sym="${esc(e.t)}" style="grid-template-columns:52px minmax(0,1fr) 56px 52px">
          <b style="color:#fff">${esc(e.t)}</b>
          <span class="mu" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.name)}</span>
          <b class="${ud(e.d5)}" style="text-align:right">${sg(e.d5, 1)}</b>
          <span class="ema-c" style="text-align:right">${sg(e.x, 1, '×')}</span>
        </div>`).join('')}
      </div>
      <div class="bx3-panel">
        <div class="bx3-hd"><span class="tt pos">Top 12 Industry ETFs (5-Day)</span><span class="sr">20d · 5d · 8EMA×ATR</span></div>
        ${iEtfs.slice(0, 12).map((e) => `<div class="bx3-row" data-bx-sym="${esc(e.t)}" style="grid-template-columns:58px 1fr 56px 52px">
          <b style="color:#fff">${esc(e.t)}</b>
          <span class="mu2" style="font-size:11px">20d ${sg(e.d20, 1)}</span>
          <b class="pos" style="text-align:right">${sg(e.d5, 1)}</b>
          <span class="ema-c" style="text-align:right">${sg(e.x, 1, '×')}</span>
        </div>`).join('')}
      </div>
      <div class="bx3-panel">
        <div class="bx3-hd"><span class="tt neg">Bottom 12 Industry ETFs (5-Day)</span><span class="sr">20d · 5d · 8EMA×ATR</span></div>
        ${iEtfs.slice(-12).reverse().map((e) => `<div class="bx3-row" data-bx-sym="${esc(e.t)}" style="grid-template-columns:58px 1fr 56px 52px">
          <b style="color:#fff">${esc(e.t)}</b>
          <span class="mu2" style="font-size:11px">20d ${sg(e.d20, 1)}</span>
          <b class="neg" style="text-align:right">${sg(e.d5, 1)}</b>
          <span class="ema-c" style="text-align:right">${sg(e.x, 1, '×')}</span>
        </div>`).join('')}
      </div>
    </div>

    <div class="bx3-panel tabular">
      <div class="bx3-hd">
        <span class="tt">Stock Leaders &amp; Laggards</span>
        <div style="display:flex;gap:4px">
          <button type="button" class="bx3-chip ${ST.stkWin === 'd1' ? 'on' : ''}" data-swin="d1">1d</button>
          <button type="button" class="bx3-chip ${ST.stkWin === 'd5' ? 'on' : ''}" data-swin="d5">5d</button>
        </div>
      </div>
      <div class="g2">
        <div>
          <div class="mu2" style="font-size:10.5px;font-weight:700;margin-bottom:5px;letter-spacing:0.04em">STRONGEST ${upS.length}</div>
          ${upS.map((s) => `<div class="bx3-row" data-bx-sym="${esc(s.t)}" style="grid-template-columns:60px minmax(0,1fr) 64px 56px">
            <b style="color:#fff">${esc(s.t)}</b>
            <span class="mu2" style="font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(gname(s.tag))}</span>
            <b class="pos" style="text-align:right">${sg(s[k], 1)}</b>
            <span class="ema-c" style="text-align:right">${sg(s.x, 1, '×')}</span>
          </div>`).join('')}
        </div>
        <div>
          <div class="mu2" style="font-size:10.5px;font-weight:700;margin-bottom:5px;letter-spacing:0.04em">WEAKEST ${dnS.length}</div>
          ${dnS.map((s) => `<div class="bx3-row" data-bx-sym="${esc(s.t)}" style="grid-template-columns:60px minmax(0,1fr) 64px 56px">
            <b style="color:#fff">${esc(s.t)}</b>
            <span class="mu2" style="font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(gname(s.tag))}</span>
            <b class="neg" style="text-align:right">${sg(s[k], 1)}</b>
            <span class="ema-c" style="text-align:right">${sg(s.x, 1, '×')}</span>
          </div>`).join('')}
        </div>
      </div>
    </div>
  </section>`;
}

export function renderBreadthPage(D, ST = { hmMetric: 'd5_med', grpWin: 'd5_med', stkWin: 'd5', selGrp: null }) {
  const M = D?._model || buildModel(D || {});
  if (!ST.selGrp) ST.selGrp = arr(M.bg?.groups)[0]?.group || 'QUANTUM';
  const asof = M.twoSys.asof;
  const built = stampIso(M.bg?.meta?.built_mt);

  return `<div class="bx3-wrap"${asof ? ` data-asof="${esc(asof)}"` : ''}${built ? ` data-built="${esc(built)}"` : ''}>
    ${renderTopTape(M)}
    ${renderFlowSec(M, ST)}
    ${renderPulseSec(M)}
    ${renderFearSec(M)}
    ${renderLeadersSec(M, ST)}
    <div class="bx3-mbg" id="bxChartModal" hidden>
      <div class="bx3-modal" role="dialog" aria-modal="true">
        <div class="bx3-mhd">
          <div style="display:flex;align-items:center;gap:10px">
            <b id="bxModSym" style="font-size:17px;color:#fff">—</b>
            <span id="bxModMeta" class="tabular mu" style="font-size:12px"></span>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <button type="button" class="bx3-chip" data-bx-tf="2m">2M</button>
            <button type="button" class="bx3-chip" data-bx-tf="10m">10M</button>
            <button type="button" class="bx3-chip" data-bx-tf="1h">1H</button>
            <button type="button" class="bx3-chip on" data-bx-tf="D">D</button>
            <button type="button" class="bx3-chip" id="bxModToWl" title="Jump to Watchlist V3 with this ticker">Open in Watchlist ↗</button>
            <button type="button" class="bx3-chip" id="bxModClose">× Close</button>
          </div>
        </div>
        <div class="bx3-mchart" id="bxModChart"></div>
        <div class="bx3-mft">
          <span>Shift + Drag: measure ($ / %) · Drag price/volume axis: scale · Double-click: reset</span>
          <span class="mu2">8 EMA gold · BB purple</span>
        </div>
      </div>
    </div>
  </div>`;
}

// ---------- Data Loading & Mounting ----------
const FILES = {
  bg: './data/breadth-groups.json',
  internals: './data/internals.json',
  series: './data/internals-series.json',
  tape: './data/breadth-tape.json',
  regime: './data/regime-2y.json',
  mrmap: './data/mrmap.json',
  themes: './data/themes-matrix.json',
  enrich: './data/watchlist-enrich.json',
};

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
  D._model = buildModel(D);
  return D;
}

export function mountBreadth(host) {
  if (!host) return null;
  if (!document.getElementById('breadthV3Css')) {
    const st = document.createElement('style');
    st.id = 'breadthV3Css';
    st.textContent = BX_V3_CSS;
    document.head.appendChild(st);
  }
  // Immediately hide any legacy #r2Regime or .sk-secbar injected into #view-breadth
  const purgeLegacy = () => {
    const vb = document.getElementById('view-breadth');
    if (!vb) return;
    vb.querySelectorAll('#r2Regime, #breadthAsOf, .sk-secbar').forEach((el) => { el.style.display = 'none'; });
  };
  purgeLegacy();

  const ST = { hmMetric: 'd5_med', grpWin: 'd5_med', stkWin: 'd5', selGrp: null, modalSym: null, modalTf: 'D' };
  const ctl = { data: null, refreshRegime: () => purgeLegacy(), adoptR2: () => { purgeLegacy(); return true; } };

  async function paintPopupChart() {
    const bg = host.querySelector('#bxChartModal');
    const cHost = host.querySelector('#bxModChart');
    if (!bg || !cHost) return;
    if (!ST.modalSym) { bg.hidden = true; return; }
    bg.hidden = false;
    const sym = ST.modalSym, tf = ST.modalTf;
    const M = ctl.data?._model;
    const mr = M?.mrBy?.get(sym), fr = M?.freshBy?.get(sym);
    const price = fr?.c ?? mr?.c, d1 = fr?.d1 ?? mr?.d1, d5 = fr?.d5 ?? mr?.d5, x8 = fr?.x ?? mr?.x;
    const symEl = host.querySelector('#bxModSym'), metaEl = host.querySelector('#bxModMeta');
    if (symEl) symEl.textContent = sym;
    if (metaEl) {
      metaEl.innerHTML = [
        price != null ? `<b style="color:#fff">${px(price)}</b>` : '',
        d1 != null ? `<span class="${ud(d1)}">${sg(d1, 1)} 1d</span>` : '',
        d5 != null ? `<span class="${ud(d5)}">${sg(d5, 1)} 5d</span>` : '',
        x8 != null ? `<span class="ema-c">${sg(x8, 2, '×')} 8EMA×ATR</span>` : '',
      ].filter(Boolean).join(' · ');
    }
    host.querySelectorAll('[data-bx-tf]').forEach((b) => b.classList.toggle('on', b.dataset.bxTf === tf));
    if (typeof window.radarFetchBars !== 'function') {
      cHost.innerHTML = '<div style="padding:20px;color:#9aa1a9">Chart feed not ready.</div>';
      return;
    }
    cHost.innerHTML = '<div style="padding:20px;color:#9aa1a9">Loading chart…</div>';
    try {
      const raw = await window.radarFetchBars(sym, tf);
      if (ST.modalSym !== sym || ST.modalTf !== tf) return;
      const bars = normalizeBars(raw);
      attachChart(cHost, bars, { tf, ticker: sym, key: `bx:${sym}`, fills: [], note: '' });
    } catch (e) {
      if (ST.modalSym === sym) cHost.innerHTML = `<div style="padding:20px;color:#c46b72">${esc(e?.message || 'Chart unavailable.')}</div>`;
    }
  }

  function paint() {
    if (!ctl.data) return;
    const scrollY = window.scrollY;
    host.innerHTML = renderBreadthPage(ctl.data, ST);
    purgeLegacy();
    if (ST.modalSym) paintPopupChart();
    window.scrollTo({ top: scrollY, behavior: 'instant' });
  }

  host.addEventListener('click', (e) => {
    if (e.target.closest('#bxModClose') || e.target === host.querySelector('#bxChartModal')) {
      ST.modalSym = null;
      const bg = host.querySelector('#bxChartModal');
      if (bg) bg.hidden = true;
      return;
    }
    if (e.target.closest('#bxModToWl') && ST.modalSym) {
      const sym = ST.modalSym;
      ST.modalSym = null;
      const bg = host.querySelector('#bxChartModal');
      if (bg) bg.hidden = true;
      window.radarSetSelected?.(sym);
      const wlBtn = document.querySelector('.view-tab[data-view="today"]');
      if (wlBtn) wlBtn.click();
      return;
    }
    const tfb = e.target.closest('[data-bx-tf]');
    if (tfb) { ST.modalTf = tfb.dataset.bxTf; paintPopupChart(); return; }
    const symEl = e.target.closest('[data-bx-sym]');
    if (symEl) { e.stopPropagation(); ST.modalSym = symEl.dataset.bxSym; paintPopupChart(); return; }
    const hm = e.target.closest('[data-hm]');
    if (hm) { ST.hmMetric = hm.dataset.hm; paint(); return; }
    const gw = e.target.closest('[data-gwin]');
    if (gw) { ST.grpWin = gw.dataset.gwin; paint(); return; }
    const sw = e.target.closest('[data-swin]');
    if (sw) { ST.stkWin = sw.dataset.swin; paint(); return; }
    const gr = e.target.closest('[data-bx-grp]');
    if (gr) { ST.selGrp = gr.dataset.bxGrp; paint(); return; }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ST.modalSym) {
      ST.modalSym = null;
      const bg = host.querySelector('#bxChartModal');
      if (bg) bg.hidden = true;
    }
  });
  window.addEventListener('resize', () => {
    const c = host.querySelector('#bxModChart');
    if (c && ST.modalSym) redraw(c);
  });

  // Watch briefly in case rc2-t3 mounts #r2Regime after Breadth loads
  if (typeof MutationObserver !== 'undefined') {
    const vb = document.getElementById('view-breadth');
    if (vb) {
      const mo = new MutationObserver(() => purgeLegacy());
      mo.observe(vb, { childList: true, subtree: true });
      setTimeout(() => mo.disconnect(), 15000);
    }
  }

  host.innerHTML = '<div style="padding:18px;color:#9aa1a9">Loading Breadth V3…</div>';
  ctl.ready = loadBreadthData().then((D) => {
    ctl.data = D;
    paint();
  });
  return ctl;
}
