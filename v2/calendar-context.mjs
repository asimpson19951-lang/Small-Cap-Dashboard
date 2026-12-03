// calendar-context.mjs: the small context strip in the chart pop-up when it is opened from a Calendar earnings row
// (V2.24.1, Austin Dec 2 2026: "add small context above in that empty gray space IE Earnings pre on this date ect,
// maybe some small minor stats"). Raw values only: no grades, no opinions. Pure functions, no DOM, no network.
// Inputs: the clicked row's own data-cw-* attributes (date, session, cap, implied move) and the chart's daily bars.

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MINUS = '−';
const num = (v) => { if (v === '' || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

export function dayLabel(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${DOW[d.getUTCDay()]} ${MON[+m[2] - 1]} ${+m[3]}`;
}
export function capBucket(v) {
  const n = num(v);
  if (n == null) return null;
  const b = n / 1e9;
  return b >= 200 ? 'mega cap' : b >= 10 ? 'large cap' : b >= 2 ? 'mid cap' : b >= 0.3 ? 'small cap' : b >= 0.05 ? 'micro cap' : 'nano cap';
}
export function fmtCap(v) {
  const n = num(v);
  return n == null ? null : n >= 1e12 ? `$${(n / 1e12).toFixed(2)}T` : n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : `$${Math.round(n / 1e6)}M`;
}
const pct = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? MINUS : ''}${Math.abs(v).toFixed(d)}%`;
const px = (v) => `$${v.toFixed(v >= 100 ? 2 : v >= 1 ? 2 : 3)}`;
const cls = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');

// Line 1: the event. data = { date, sess: 'BMO'|'AMC'|'', pre: bool, name?: string }.
export function eventLine(data) {
  const day = dayLabel(data?.date);
  const when = data?.sess === 'BMO' ? 'before the open' : data?.sess === 'AMC' ? 'after the close' : 'time not set';
  const name = data?.name ? `${data.name} · ` : '';
  return `${name}Earnings ${day || 'date not set'} · ${when}${data?.pre ? ' · Day before earnings' : ''}`;
}

// V2.24.1 fix 3: the as-of date of the last daily bar. Daily bars stamped at UTC midnight are that date; other stamps use the ET date.
const ET_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const MT_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' });
export function barDateIso(t) {
  if (!Number.isFinite(t)) return null;
  return t % 86400000 === 0 ? new Date(t).toISOString().slice(0, 10) : ET_DAY.format(new Date(t));
}
function asOfText(t, now) {
  const iso = barDateIso(t);
  if (!iso) return '';
  const today = MT_DAY.format(new Date(now));
  const age = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 86400000;
  return age > 4 ? ` (last bar ${dayLabel(iso)})` : ` (${dayLabel(iso)})`;
}

// Wilder ATR(14) and EMA(8) on daily bars [{t,o,h,l,c}], oldest first. Same definition as the board's stretch
// (rc2-t1-lib.mjs atrWilder / chart-core indicators): EMA8 seeded on the first close, ATR seeded on the mean of the first 14 TRs.
export function ema8Last(bars) {
  if (bars.length < 8) return null;
  const k = 2 / 9; let e = null;
  for (const b of bars) e = e == null ? b.c : b.c * k + e * (1 - k);
  return e;
}
export function atr14Last(bars) {
  if (bars.length < 14) return null;
  const tr = bars.map((b, i) => (i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c))));
  let a = tr.slice(0, 14).reduce((x, y) => x + y, 0) / 14;
  for (let i = 14; i < bars.length; i++) a = (a * 13 + tr[i]) / 14;
  return a;
}
export function bbLast(bars) {
  if (bars.length < 20) return null;
  const w = bars.slice(-20).map((b) => b.c), mu = w.reduce((x, y) => x + y, 0) / 20;
  const sd = Math.sqrt(Math.max(0, w.reduce((x, y) => x + y * y, 0) / 20 - mu * mu));
  return { upper: mu + 2 * sd, lower: mu - 2 * sd };
}

// Stats from daily bars. Returns [{ label, text, cls }] (each only when the data exists).
export function barStats(bars, now = Date.now()) {
  const out = [];
  if (!Array.isArray(bars) || !bars.length) return out;
  const last = bars[bars.length - 1], close = last?.c;
  if (!Number.isFinite(close) || close <= 0) return out;
  out.push({ label: 'Close', text: px(close) + asOfText(last.t, now), cls: '' });
  if (bars.length >= 2 && bars[bars.length - 2].c > 0) {
    const ch = (close / bars[bars.length - 2].c - 1) * 100;
    out.push({ label: '1-day', text: pct(ch), cls: cls(ch) });
  }
  const e = ema8Last(bars), a = atr14Last(bars);
  if (e != null && a != null && a > 0 && e > 0) {
    const x = (close - e) / a, p = (close / e - 1) * 100;
    out.push({ label: 'vs 8 EMA', text: `${x > 0 ? '+' : x < 0 ? MINUS : ''}${Math.abs(x).toFixed(1)}× ATR · ${pct(p)}`, cls: cls(x) });
  }
  const bb = bbLast(bars);
  if (bb) {
    const t = close > bb.upper ? `above upper by ${((close / bb.upper - 1) * 100).toFixed(1)}%` : close < bb.lower ? `below lower by ${((1 - close / bb.lower) * 100).toFixed(1)}%` : 'inside';
    out.push({ label: 'Bollinger 20,2', text: t, cls: close > bb.upper ? 'up' : close < bb.lower ? 'dn' : '' });
  }
  // the window the chart opens on (chart-core default: the last 120 daily bars), so the High / Low match its own tags
  const win = bars.slice(-120);
  const hi = Math.max(...win.map((b) => b.h)), lo = Math.min(...win.map((b) => b.l));
  if (hi > 0 && lo > 0) {
    out.push({ label: `High (${win.length} days)`, text: `${px(hi)} · ${pct((hi / close - 1) * 100)}`, cls: '' });
    out.push({ label: 'Low', text: `${px(lo)} · ${pct((lo / close - 1) * 100)}`, cls: '' });
  }
  return out;
}

// Stats the Calendar row itself carries (market cap, options-implied move).
export function rowStats(data) {
  const out = [];
  const cap = num(data?.cap);
  if (cap != null) out.push({ label: 'Cap', text: `${fmtCap(cap)} · ${capBucket(cap)}`, cls: '' });
  const im = num(data?.im);
  if (im != null) out.push({ label: 'Implied move', text: `±${im.toFixed(1)}%`, cls: '' });
  return out;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// bars: normalized daily bars, or null while loading / when they failed.
export function contextHtml(data, bars) {
  const stats = [...barStats(bars), ...rowStats(data)];
  const l2 = stats.map((s) => `<span class="rcx-s"><i>${esc(s.label)}</i> <b${s.cls ? ` class="${s.cls}"` : ''}>${esc(s.text)}</b></span>`).join('');
  return `<div class="rcx-l1">${esc(eventLine(data))}</div>${l2 ? `<div class="rcx-l2">${l2}</div>` : ''}`;
}

// The clicked Calendar row's data-cw-* attributes -> context data (null when the row is not a Calendar earnings row).
export function dataFromRow(el) {
  const d = el?.dataset;
  if (!d || d.cwDate === undefined) return null;
  return { date: d.cwDate || null, sess: d.cwSess || '', pre: d.cwPre === '1', cap: num(d.cwCap), im: num(d.cwIm) };
}
