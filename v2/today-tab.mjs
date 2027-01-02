// today-tab.mjs: Watchlist V3 — Chart-First 3-Column Execution Desk (Full-Bleed)
// Austin's locked spec (Dec 20, 2026):
//   - Full-bleed edge-to-edge 3-column cockpit (zero dead margins left/right)
//   - Top strip: 1 tight row of RS / RW Rotation (NO indices)
//   - Left tape: SC | ML/LC + Up/Down filter + >=1M floor + Sort (8E×ATR, RSI, Streak, RVOL) + Search
//   - Center (~58%): Massive shared 2M / 10M / 1H / D TradingView-copy chart + 2-yr stretch range gauge
//   - Right Dossier:
//       * Color law: 8 EMA ALWAYS gold (#ff9800), Bollinger Bands ALWAYS purple (#a23bc4)
//       * Expanded Bollinger Band primitives (State, Outside %, z20, Upper/Lower band levels + width %)
//       * (1) Multi-Day Extension Ladder (ALL caps)
//       * (4) 52-Week & 2-Yr Own History (ALL caps)
//       * (2) Earnings & Implied Move (MC & LC >=$2B only)
//       * (3) Halt & Volatility Context (SC <$2B only)
//       * Dilution / SEC EDGAR $0/mo (SC & MC <$10B only — hidden on LC)
//       * (5) Today's DAS Fills (ALL caps — ONLY shown if traded today)
//       * My Radar note (ONLY shown if matched to the selected ticker)
//       * Latest Headline & 24h News
import { attachChart, normalizeBars, redraw, focusDate } from './chart-core.mjs?v=V2.28.4';
import { marketSessionClock, isTradingSession, sessionCloseMinute } from './market-calendar.mjs';

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const K8 = 2 / 9;
const BUCKETS = ['MICRO', 'SMALL', 'MID', 'LARGE'];
const MIN_PRICE = 1;
const MIN_DV_K = 5000;
const MIN_SHARES = 1_000_000;
const PER_SIDE = 5;
const NEWS_MAX = 8;
const NEWS_MAX_AGE_MS = 24 * 3600 * 1000;
const SYS_STORE = 'radar.v3.execSys';
const FLOOR_STORE = 'radar.v3.execFloor';

// ---------- formatting ----------
export const fin = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');
export const px = (v) => { v = fin(v); return v == null ? 'n/a' : '$' + (v >= 1000 ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v < 1 ? v.toFixed(4) : v.toFixed(2)); };
export const pct = (v, d = 1) => { v = fin(v); return v == null ? 'n/a' : sg(v) + Math.abs(v).toFixed(d) + '%'; };
export const xa = (v) => { v = fin(v); return v == null ? 'n/a' : sg(v) + Math.abs(v).toFixed(2) + '×'; };
export const capf = (m) => { m = fin(m); return m == null ? 'n/a' : m >= 1e6 ? '$' + (m / 1e6).toFixed(2) + 'T' : m >= 1000 ? '$' + (m / 1000).toFixed(1) + 'B' : '$' + Math.round(m) + 'M'; };
export const shf = (sh) => { sh = fin(sh); return sh == null ? 'n/a' : sh >= 1e6 ? (sh / 1e6).toFixed(1) + 'M' : sh >= 1e3 ? Math.round(sh / 1e3) + 'K' : String(Math.round(sh)); };
export const zf = (z) => { z = fin(z); return z == null ? 'n/a' : sg(z) + Math.abs(z).toFixed(2) + 'σ'; };
const ud = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
const MT = { timeZone: 'America/Denver' };
function mtParts(ms, opts) { return Object.fromEntries(new Intl.DateTimeFormat('en-US', { ...MT, ...opts }).formatToParts(new Date(ms)).map((p) => [p.type, p.value])); }
export function mtClock(ms) { if (!Number.isFinite(ms)) return 'n/a'; const p = mtParts(ms, { hour: 'numeric', minute: '2-digit', hour12: true }); return `${p.hour}:${p.minute} ${String(p.dayPeriod).toUpperCase()} MT`; }
export function mtDay(ms) { if (!Number.isFinite(ms)) return 'n/a'; const p = mtParts(ms, { weekday: 'short', month: 'short', day: 'numeric' }); return `${p.weekday} ${p.month} ${p.day}`; }
export function fmtDay(iso) { return iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'n/a'; }
export function hm12(h, m = 0) { const hh = ((Math.floor(h) % 24) + 24) % 24; return `${hh % 12 === 0 ? 12 : hh % 12}:${String(m).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; }
export function ageText(ms, now = Date.now()) { if (!Number.isFinite(ms)) return 'n/a'; const m = Math.max(0, Math.round((now - ms) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${(m / 60).toFixed(1)} h ago` : `${(m / 1440).toFixed(1)} days ago`; }
const ET_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export const etDate = (ms) => ET_FMT.format(new Date(ms));
export const dayKey = (ms) => (ms % 86400000 === 0 ? new Date(ms).toISOString().slice(0, 10) : etDate(ms));
export function nextSession(dateIso) { let ms = Date.parse(`${dateIso}T00:00:00Z`); for (let n = 0; n < 10; n++) { ms += 86400000; const key = new Date(ms).toISOString().slice(0, 10); if (isTradingSession(key)) return key; } return null; }

// ---------- exported pure helpers (preserved for lab tests) ----------
export function emaLast(closes, n = 8) { if (!closes.length) return null; const k = 2 / (n + 1); let e = closes[0]; for (let i = 1; i < closes.length; i++) e += k * (closes[i] - e); return e; }
export function wilderAtr(bars, n = 14) { if (bars.length < n + 1) return null; const tr = bars.map((b, i) => (i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)))); let a = tr.slice(1, n + 1).reduce((s, v) => s + v, 0) / n; for (let i = n + 1; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n; return a; }
export function wilderRsi(closes, n = 14) { if (closes.length < n + 1) return null; let g = 0, l = 0; for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; if (d >= 0) g += d; else l -= d; } g /= n; l /= n; for (let i = n + 1; i < closes.length; i++) { const d = closes[i] - closes[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; } return l === 0 ? 100 : 100 - 100 / (1 + g / l); }
const ET_HM = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const etMinute = (ms) => { const p = ET_HM.formatToParts(new Date(ms)); return Number(p.find((x) => x.type === 'hour').value) * 60 + Number(p.find((x) => x.type === 'minute').value); };
export function marketLine(dBars, mBars, sessionDate, regularOnly = false) {
  const done = (dBars || []).filter((b) => dayKey(b.t) < sessionDate);
  let m = mBars || [];
  if (regularOnly) m = m.filter((b) => !(etDate(b.t) === sessionDate && etMinute(b.t) >= 960));
  if (done.length < 20 || !m.length) return null;
  const p = m[m.length - 1].c, prev = done[done.length - 1].c;
  const closes = done.map((b) => b.c), e8 = emaLast(closes, 8), atr = wilderAtr(done, 14);
  if (e8 == null || !atr) return null;
  const e8Live = e8 + K8 * (p - e8);
  const today = m.filter((b) => etDate(b.t) === sessionDate);
  let pv = 0, vv = 0; for (const b of today) { if (b.v) { pv += ((b.h + b.l + b.c) / 3) * b.v; vv += b.v; } }
  return { p, chg: (p / prev - 1) * 100, x8: (p - e8Live) / atr, vwp: vv ? (p / (pv / vv) - 1) * 100 : null, rsi: wilderRsi([...closes, p], 14), at: m[m.length - 1].t };
}
export function decodeMr(doc) {
  const cols = doc?.cols || [], by = new Map();
  const bk = Array.isArray(doc?.buckets) && doc.buckets.length ? doc.buckets : BUCKETS;
  for (const r of doc?.rows || []) { const o = {}; cols.forEach((c, i) => { o[c] = r[i]; }); o.bkt = bk[o.bkt] ?? String(o.bkt); by.set(o.t, o); }
  const sectors = Array.isArray(doc?.sectors) ? doc.sectors : [], industries = Array.isArray(doc?.industries) ? doc.industries : [];
  for (const o of by.values()) { o.secName = sectors[o.sec] ?? null; o.indName = industries[o.ind] ?? null; }
  return { by, asof: doc?.asof || null, asofLabel: doc?.asof_label || null, builtMt: doc?.built_mt || null };
}
export const BAD_PRINT_PTS = 5, MAX_X8 = 8;
export const panelShown = (panel) => !!panel && !panel.hidden && !!panel.getClientRects && panel.getClientRects().length > 0;
export const estAvgShares = (r, price) => { const dvol = fin(r?.dvol), dv = fin(r?.dv), p = fin(price ?? r?.c); if (dvol != null && p > 0) return dvol / p; return dv != null && p > 0 ? (dv * 1000) / p : null; };
export const capTier = (capM, bkt) => {
  const c = fin(capM);
  if (c != null) return c < 2000 ? 'SC' : c < 10000 ? 'MC' : 'LC';
  if (bkt === 'MICRO' || bkt === 'SMALL') return 'SC';
  if (bkt === 'MID') return 'MC';
  return 'LC';
};
export function indexSecFilings(doc) {
  const by = new Map();
  for (const row of doc?.rows || []) { const t = String(row?.ticker || '').toUpperCase(); if (!t) continue; if (!by.has(t)) by.set(t, []); by.get(t).push(row); }
  return { by, asofMt: doc?.asof_mt || null, lookbackFrom: doc?.lookback_from || null, count: doc?.count || 0 };
}
export function indexHalts(doc) {
  const by = new Map();
  for (const r of doc?.rows || []) { const t = String(r?.symbol || '').toUpperCase(); if (!t) continue; if (!by.has(t)) by.set(t, []); by.get(t).push(r); }
  return { by, asofMt: doc?.asof_mt || null, count: doc?.count || 0 };
}
export function indexRegShoExempt(doc) {
  const regsho = new Map();
  for (const [k, v] of Object.entries(doc?.regsho || {})) {
    const t = String(k || '').trim().toUpperCase();
    if (t && v) regsho.set(t, v);
  }
  const exempt = new Map();
  for (const [k, v] of Object.entries(doc?.exempt || {})) {
    const t = String(k || '').trim().toUpperCase();
    if (t && v) exempt.set(t, v);
  }
  return {
    regsho,
    exempt,
    session: doc?.session || null,
    builtMt: doc?.built_mt || null,
    counts: doc?.counts || { regsho_total: regsho.size, exempt_spikes: exempt.size, both: 0 },
  };
}
function shortIsoDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'T+1';
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
export function regShoExemptBadges(ticker, idx) {
  const sym = String(ticker || '').trim().toUpperCase();
  if (!sym || !idx) return { regsho: null, exempt: null, t1Date: null, t1Short: null, badges: [] };
  const regsho = idx.regsho?.get(sym) || null;
  const exempt = idx.exempt?.get(sym) || null;
  const badges = [];
  if (regsho) {
    const dt = regsho.date || idx.session || null;
    const dtS = dt ? shortIsoDate(dt) : 'T+1';
    const ex = regsho.ex || 'US Exchange';
    badges.push({
      kind: 'REG_SHO',
      label: 'REG SHO',
      shortLabel: 'REG SHO',
      cls: 'regsho',
      t1Date: dt,
      title: `Reg SHO Threshold Security · ${ex}${regsho.rule3210 ? ' · Rule 3210' : ''} · T+1 ${dtS}${dt ? ` (${dt})` : ''}`,
    });
  }
  if (exempt) {
    const dt = idx.session || null;
    const dtS = dt ? shortIsoDate(dt) : 'T+1';
    const pctVal = fin(exempt.pct);
    const volVal = fin(exempt.vol);
    const totVal = fin(exempt.tot);
    const ratioVal = fin(exempt.ratio);
    const avg20Val = fin(exempt.avg20);
    const pctTxt = pctVal != null ? `${pctVal.toFixed(1)}%` : 'spike';
    const ratioTxt = ratioVal != null ? ` · ${ratioVal.toFixed(1)}× 20d avg (${shf(avg20Val)} sh)` : '';
    badges.push({
      kind: 'EXEMPT_SPIKE',
      label: `EXEMPT SPIKE · ${pctTxt}`,
      shortLabel: 'EXEMPT',
      cls: 'exempt',
      t1Date: dt,
      title: `FINRA Short Exempt Spike · ${pctTxt} of vol (${shf(volVal)} / ${shf(totVal)} sh)${ratioTxt} · T+1 ${dtS}${dt ? ` (${dt})` : ''}`,
    });
  }
  const t1Date = regsho?.date || idx.session || null;
  return { regsho, exempt, t1Date, t1Short: t1Date ? shortIsoDate(t1Date) : null, badges };
}
export const usdShort = (v) => {
  v = fin(v);
  if (v == null) return 'n/a';
  const a = Math.abs(v), sgv = v < 0 ? '−' : '';
  if (a >= 1e9) return `${sgv}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sgv}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${sgv}$${Math.round(a / 1e3)}K`;
  return `${sgv}$${Math.round(a)}`;
};
export const fmtSignedUsd = (v) => {
  v = fin(v);
  if (v == null) return 'n/a';
  const s = v > 0 ? '+' : v < 0 ? '−' : '';
  const a = Math.abs(v);
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3)}K`;
  return `${s}$${Math.round(a)}`;
};
export function indexGamma(doc) {
  const by = new Map();
  const list = Array.isArray(doc?.tickers) ? doc.tickers : (Array.isArray(doc?.rows) ? doc.rows : []);
  for (const row of list) {
    const sym = String(row?.t ?? row?.ticker ?? '').trim().toUpperCase();
    if (sym) by.set(sym, row);
  }
  return {
    by,
    oiAsof: doc?.oi_asof || null,
    levelsForSession: doc?.levels_for_session || null,
  };
}
export function renderDealerGammaStrip(ticker, tier, gammaIdx) {
  if (tier !== 'MC' && tier !== 'LC') return '';
  const sym = String(ticker || '').trim().toUpperCase();
  if (!sym || !gammaIdx?.by) return '';
  const row = gammaIdx.by.get(sym);
  if (!row || row.greeks_ok === false) return '';
  const cw = fin(row.call_wall);
  const pw = fin(row.put_wall);
  const flip = fin(row.flip);
  const flipDist = fin(row.flip_dist_pct);
  const netGex = fin(row.net_gex);
  const oiStamp = gammaIdx.oiAsof ? `OI ${esc(gammaIdx.oiAsof)}` : 'OI n/a';
  const sessTip = gammaIdx.levelsForSession ? `Levels for ${gammaIdx.levelsForSession} · Dealer assumed long calls / short puts` : 'Dealer assumed long calls / short puts';
  const gexCls = netGex == null ? '' : (netGex > 0 ? 'gamma-pos' : netGex < 0 ? 'gamma-neg' : '');
  const flipSub = flip != null && flipDist != null ? `<span class="sub">${esc(pct(flipDist, 1))}</span>` : '';
  return `<div class="panel ex-card gamma-card" data-dealer-gamma="${esc(sym)}" title="${esc(sessTip)}">
    <div class="box-hd"><span class="tt">Dealer Gamma</span><span class="sr tabular">${oiStamp}</span></div>
    <div class="gamma-strip tabular">
      <div class="gamma-cell"><span class="k">Call Wall</span><span class="v ${cw != null ? 'gamma-pos' : ''}">${esc(px(cw))}</span></div>
      <div class="gamma-cell"><span class="k">Put Wall</span><span class="v ${pw != null ? 'gamma-neg' : ''}">${esc(px(pw))}</span></div>
      <div class="gamma-cell"><span class="k">Zero-Gamma Flip</span><span class="v ${flip != null ? 'gamma-flip' : ''}">${esc(px(flip))}</span>${flipSub}</div>
      <div class="gamma-cell"><span class="k">Net GEX</span><span class="v ${gexCls}">${esc(fmtSignedUsd(netGex))}</span></div>
    </div>
  </div>`;
}
export function renderOfferingSnippet(snippet) {
  if (!snippet || typeof snippet !== 'object') return '';
  const quote = String(snippet.quote || '').trim();
  if (!quote) return '';
  const form = String(snippet.form || 'SEC').trim();
  const filingDate = String(snippet.filingDate || '').trim();
  const metaLbl = filingDate ? `${form} · ${filingDate}` : form;
  const safeUrl = /^https?:\/\//i.test(String(snippet.url || '')) ? snippet.url : null;
  const linkHtml = safeUrl
    ? `<a class="sec-link" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(metaLbl)} ↗</a>`
    : `<span class="mu2">${esc(metaLbl)}</span>`;
  return `<div class="edgar-excerpt" data-offering-snippet="1">
    <div class="edgar-exc-hd"><span class="edgar-exc-lbl">SEC Cover Excerpt</span>${linkHtml}</div>
    <div class="edgar-exc-q">“${esc(quote)}”</div>
  </div>`;
}
export function renderForm4SummaryBar(form4Summary) {
  if (!form4Summary || typeof form4Summary !== 'object') return '';
  const win = fin(form4Summary.windowDays) ?? 90;
  if (form4Summary.fpiExempt === true) {
    return `<div class="f4-bar tabular" data-form4-summary="fpi"><span class="mu">Form 4 (${win}d):</span> <span class="mu2">n/a (FPI exempt)</span></div>`;
  }
  const buyUsd = fin(form4Summary.buyUsd);
  const buyCount = fin(form4Summary.buyCount);
  const sellUsd = fin(form4Summary.sellUsd);
  const sellCount = fin(form4Summary.sellCount);
  const buyTxt = buyUsd != null ? usdShort(buyUsd) : 'n/a';
  const buyN = buyCount != null ? String(Math.round(buyCount)) : 'n/a';
  const sellTxt = sellUsd != null ? usdShort(sellUsd) : 'n/a';
  const sellN = sellCount != null ? String(Math.round(sellCount)) : 'n/a';
  const pill10b51 = form4Summary.has10b51 === true
    ? ` <span class="tag f4-10b51" title="Includes Rule 10b5-1 trading plan filing">10b5-1</span>`
    : '';
  return `<div class="f4-bar tabular" data-form4-summary="domestic"><span class="mu">Form 4 (${win}d):</span> <span class="${buyUsd > 0 ? 'f4-buy' : 'mu'}">Buy ${esc(buyTxt)} (${esc(buyN)})</span> <span class="mu2">·</span> <span class="${sellUsd > 0 ? 'f4-sell' : 'mu'}">Sell ${esc(sellTxt)} (${esc(sellN)})</span>${pill10b51}</div>`;
}
export function renderForm4Filings(form4Summary) {
  if (!form4Summary || form4Summary.fpiExempt === true) return '';
  const filings = Array.isArray(form4Summary.filings) ? form4Summary.filings : [];
  if (!filings.length) return '';
  const rows = filings.map((f) => {
    const buyUsd = fin(f?.buyUsd);
    const sellUsd = fin(f?.sellUsd);
    const buyTx = fin(f?.buyTx) ?? 0;
    const sellTx = fin(f?.sellTx) ?? 0;
    const buySh = fin(f?.buyShares);
    const sellSh = fin(f?.sellShares);
    const pills = [];
    if (buyTx > 0 || (buyUsd != null && buyUsd > 0)) {
      const lbl = buyUsd != null && buyUsd > 0 ? usdShort(buyUsd) : (buySh != null && buySh > 0 ? `${shf(buySh)} sh` : 'Buy');
      pills.push(`<span class="tag f4-pill-buy">P ${esc(lbl)}</span>`);
    }
    if (sellTx > 0 || (sellUsd != null && sellUsd > 0)) {
      const lbl = sellUsd != null && sellUsd > 0 ? usdShort(sellUsd) : (sellSh != null && sellSh > 0 ? `${shf(sellSh)} sh` : 'Sell');
      pills.push(`<span class="tag f4-pill-sell">S ${esc(lbl)}</span>`);
    }
    if (!pills.length) pills.push(`<span class="mu2">Non-P/S</span>`);
    if (f?.is10b51 === true) pills.push(`<span class="tag f4-10b51">10b5-1</span>`);
    const safeUrl = /^https?:\/\//i.test(String(f?.url || '')) ? f.url : null;
    const link = safeUrl
      ? `<a class="sec-link" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Form ${esc(f?.form || '4')} ↗</a>`
      : `<span class="mu2">Form ${esc(f?.form || '4')}</span>`;
    return `<tr><td class="tabular mu2">${esc(f?.date || 'n/a')}</td><td><b style="color:#fff">${esc(f?.owner || 'Unknown')}</b></td><td class="mu">${esc(f?.title || f?.role || '—')}</td><td><div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center">${pills.join('')}</div></td><td>${link}</td></tr>`;
  }).join('');
  return `<table class="ex-mtable" data-form4-filings="1"><thead><tr><th>Date</th><th>Insider</th><th>Title</th><th>Open-Market P/S</th><th>Filing</th></tr></thead><tbody>${rows}</tbody></table>`;
}
export function todayTrueRange(bar, prevClose, p) { if (!bar || !(prevClose > 0) || fin(bar.h) == null || fin(bar.l) == null) return null; const h = p != null ? Math.max(bar.h, p) : bar.h, l = p != null ? Math.min(bar.l, p) : bar.l; return Math.max(h - l, Math.abs(h - prevClose), Math.abs(l - prevClose)); }
export function sessionBar(dBars, sessionDate) { const bars = dBars || []; const i = bars.findIndex((b) => dayKey(b.t) === sessionDate); if (i < 0) return null; return { h: bars[i].h, l: bars[i].l, c: bars[i].c, prevC: i > 0 ? bars[i - 1].c : null, day: sessionDate }; }
export function liveReading(r, live, overlay, bar = null) {
  if (!r) return null;
  const closeBased = { p: r.c, chg: fin(r.d1), x8: fin(r.x ?? r.x8), e8p: fin(r.e8p), live: false, exact: true };
  if (!overlay || !live || fin(live.price) == null || !(r.atr > 0) || r.e8 == null || !(r.c > 0)) return closeBased;
  const p = Number(live.price), chg = fin(live.change_pct);
  if (chg != null && Math.abs((p / r.c - 1) * 100 - chg) > BAD_PRINT_PTS) return { p: null, chg: null, x8: null, e8p: null, live: false, exact: false, badPrint: true };
  const tr = todayTrueRange(bar, r.c, p), exact = tr != null;
  const e8L = r.e8 + K8 * (p - r.e8), atrL = (13 * r.atr + (exact ? tr : Math.abs(p - r.c))) / 14;
  return { p, chg, x8: (p - e8L) / atrL, e8p: (p / e8L - 1) * 100, live: true, exact, atrToday: atrL };
}
export function cardPriceFromBar(bar, completed) { if (!bar || fin(bar.c) == null || !(bar.prevC > 0)) return { price: null, chg: null, label: 'n/a' }; return { price: bar.c, chg: (bar.c / bar.prevC - 1) * 100, label: completed ? 'regular close' : 'daily bar so far' }; }
export function pctlText(o) { if (o.ext && o.x8 != null && o.hi != null && o.x8 >= o.hi) return '2y HI'; if (o.ext && o.x8 != null && o.lo != null && o.x8 <= o.lo) return '2y LO'; return o.pc == null ? '—' : o.pc.toFixed(1) + '%'; }
export const useLive = (mrAsof, sessionDate, snapSession) => !!(sessionDate && sessionDate > (mrAsof || '') && snapSession && snapSession === sessionDate);
export const isExtreme = (r, x8) => x8 != null && r?.lo != null && r?.hi != null && (x8 >= r.hi || x8 <= r.lo);
export function pickWatching(mr, liveMap, overlay, cap, per = PER_SIDE) {
  const out = [];
  for (const r of mr.by.values()) {
    if (cap !== 'ALL' && r.bkt !== cap) continue;
    if (!(r.dv >= MIN_DV_K)) continue;
    const live = liveMap.get(r.t);
    if (overlay && !live) continue;
    const q = liveReading(r, live, overlay);
    if (!q || q.x8 == null || !(q.p >= MIN_PRICE) || Math.abs(q.x8) > MAX_X8) continue;
    out.push({ ...r, ...q, ext: q.exact && isExtreme(r, q.x8) });
  }
  return { above: out.filter((o) => o.x8 > 0).sort((a, b) => b.x8 - a.x8).slice(0, per), below: out.filter((o) => o.x8 < 0).sort((a, b) => a.x8 - b.x8).slice(0, per), pool: out.length };
}
const FILLER_PUB = /motley\s*fool|zacks/i;
const FILLER_TITLE = /^why\b.{0,90}\b(stock|shares)\b.{0,60}\btoday\b/i;
export function isFiller(item) { return FILLER_PUB.test(String(item?.source ?? item?.publisher ?? '')) || FILLER_TITLE.test(String(item?.headline ?? item?.title ?? '').trim()); }
export function freshNews(items, tickers, now = Date.now(), max = NEWS_MAX) {
  const want = new Set(tickers), seen = new Set(), out = [];
  const rows = (items || []).map((n) => ({ ...n, _t: Date.parse(n?.published_at || '') })).filter((n) => Number.isFinite(n._t)).sort((a, b) => b._t - a._t);
  for (const n of rows) {
    const t = String(n.ticker || '').toUpperCase(), title = String(n.headline ?? n.title ?? '').trim();
    if (!want.has(t) || !title || isFiller(n) || now - n._t > NEWS_MAX_AGE_MS || n._t - now > 3600000) continue;
    const key = `${t}|${title.toLowerCase()}`; if (seen.has(key)) continue; seen.add(key);
    out.push({ t, title, pub: String(n.source ?? n.publisher ?? ''), at: n._t, url: /^https?:\/\//i.test(String(n.url || '')) ? n.url : null });
    if (out.length >= max) break;
  }
  return out;
}
export function sessionDays(clock) { if (!clock) return []; const days = []; if (!clock.closedDay) days.push(clock.date); const nx = nextSession(clock.date); if (nx) days.push(nx); return days; }
export function erWhen(row, date) { const t = String(row?.time || ''), closeEt = sessionCloseMinute(date) ?? 960; if (/pre/i.test(t)) return 'before 7:30 AM MT'; if (/after|post/i.test(t)) { const mt = closeEt - 120; return `after ${hm12(Math.floor(mt / 60), mt % 60)} MT`; } return 'time n/a'; }
export function scheduleFor(date, cons, econ, spreads, mr, watch) {
  const spBy = new Map(((spreads || {}).earnings || []).map((e) => [String(e.ticker || '').toUpperCase(), e]));
  const ev = ((econ || {}).rows || []).filter((e) => e.date === date);
  const watchSet = new Set(watch || []);
  const er = ((cons || {}).rows || []).filter((e) => e.report_date === date).map((e) => {
    const t = String(e.symbol || '').toUpperCase(), m = mr?.by?.get(t), sp = spBy.get(t);
    return { t, name: e.name || m?.name || '', cap: fin(e.market_cap) != null ? e.market_cap / 1e6 : fin(m?.cap), when: erWhen(e, date), after: /after|post/i.test(String(e.time || '')), d5: fin(m?.d5), x: fin(m?.x), impl: fin(sp?.implied_move_pct), past: fin(sp?.mean_abs_pct), watched: watchSet.has(t) };
  }).filter((e) => (e.cap != null && e.cap >= 2000) || e.watched);
  return { ev, er };
}
export function nextEarnings(t, cons) {
  const sym = String(t || '').toUpperCase();
  const row = ((cons || {}).rows || []).filter((e) => String(e.symbol || '').toUpperCase() === sym).sort((a, b) => String(a.report_date).localeCompare(String(b.report_date)))[0];
  if (row) return { date: row.report_date, when: /pre/i.test(String(row.time || '')) ? 'BMO' : /after|post/i.test(String(row.time || '')) ? 'AMC' : 'time n/a' };
  const n = ((cons || {}).next_er || {})[sym];
  return n?.date ? { date: n.date, when: 'time n/a' } : null;
}

// ================= FULL-BLEED MOCK 3 CSS (8 EMA = GOLD #ff9800, BB = PURPLE #a23bc4) =================
const CSS = `
#view-today {
  --ema-gold: #c98c32;
  --ema-border: #9e6c24;
  --bb-purple: #711e7f;
  --bb-purple-hi: #9d46ad;
  background: #0b0d10;
  color: #e6e8ec;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  -webkit-font-smoothing: antialiased;
}
#view-today * { box-sizing: border-box; }
#view-today .tabular { font-variant-numeric: tabular-nums; }
#view-today .pos { color: #5ea87e !important; }
#view-today .neg { color: #c46b72 !important; }
#view-today .stk-up { color: #6fa686 !important; font-weight: 600; }
#view-today .stk-dn { color: #ba7379 !important; font-weight: 600; }
#view-today .warn { color: #c9b56c !important; }
#view-today .ema-c { color: var(--ema-gold) !important; }
#view-today .bb-c { color: var(--bb-purple-hi) !important; }
#view-today .mu { color: #9aa1a9; }
#view-today .mu2 { color: #8d949e; }

/* Full-bleed edge-to-edge shell (ZERO left/right dead margins) */
#view-today .ex-shell {
  width: 100%;
  height: calc(100vh - 44px); min-height: 640px;
  padding: 8px 10px 10px;
  display: flex; flex-direction: column; gap: 8px;
  overflow: hidden;
}
#view-today .panel { background: #101318; border: 1px solid #242933; border-radius: 6px; }
#view-today .subcard { background: #14171c; border: 1px solid #22262f; border-radius: 4px; padding: 7px 9px; }

/* Two dedicated clickable RS | RW Rotation Tapes + Expand Drawer */
#view-today .ex-rot-wrap { position: relative; flex: 0 0 auto; }
#view-today .ex-rot {
  display: grid; grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr) auto;
  align-items: center; gap: 8px; padding: 5px 10px; font-size: 12px;
}
#view-today .ex-rot-lane {
  display: flex; align-items: center; gap: 5px; overflow-x: auto; white-space: nowrap; scrollbar-width: none; min-width: 0;
  -webkit-mask-image: linear-gradient(to right, #000 92%, transparent 100%);
  mask-image: linear-gradient(to right, #000 92%, transparent 100%);
}
#view-today .ex-rot-lane::-webkit-scrollbar { display: none; }
#view-today .ex-rot-div { width: 1px; height: 20px; background: #242933; }
#view-today .ex-rot-pill {
  all: unset; cursor: pointer; display: inline-flex; align-items: baseline; gap: 5px;
  padding: 3px 8px; background: #14171c; border: 1px solid #22262f; border-radius: 4px; white-space: nowrap;
}
#view-today .ex-rot-pill:hover { border-color: #4b525e; }
#view-today .ex-rot-pill.active { background: #232830; border-color: var(--ema-gold); }
#view-today .ex-rs { font-size: 10px; font-weight: 700; padding: 2px 5px; border-radius: 3px; background: rgba(94,168,126,0.14); color: #5ea87e; border: 1px solid rgba(94,168,126,0.35); flex: 0 0 auto; }
#view-today .ex-rw { font-size: 10px; font-weight: 700; padding: 2px 5px; border-radius: 3px; background: rgba(196,107,114,0.14); color: #c46b72; border: 1px solid rgba(196,107,114,0.35); flex: 0 0 auto; }
#view-today .ex-rot-drawer {
  position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 30;
  background: #101318; border: 1px solid #343c48; border-radius: 6px; padding: 12px;
  box-shadow: 0 18px 42px rgba(0,0,0,0.65); max-height: 70vh; overflow: auto;
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px;
}
#view-today .ex-rot-drawer[hidden] { display: none; }
#view-today .ex-rd-card { background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 10px; margin-bottom: 7px; }
#view-today .ex-rd-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 5px; }
#view-today .ex-rd-hd:hover b { text-decoration: underline; }
#view-today .ex-rd-chips { display: flex; flex-wrap: wrap; gap: 4px; }
#view-today .ex-grp-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding: 5px 8px; background: #1a1c22; border-bottom: 1px solid #2c313a; font-size: 11.5px;
}
#view-today .sq-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; margin-bottom: 6px; }
#view-today .sq-row {
  all: unset; box-sizing: border-box; width: 100%; cursor: pointer;
  display: flex; justify-content: space-between; align-items: center;
  font-size: 11.5px; color: #cfd3d8; padding: 4px 5px; border-top: 1px solid #1e222a; border-radius: 3px;
}
#view-today .sq-row:hover { background: rgba(255,255,255,0.06); color: #ffffff; }
#view-today .sq-row.sq-active { background: rgba(201,140,50,0.14); box-shadow: inset 2px 0 0 var(--ema-gold); }

/* Clickable Country Origin Pill & Ask-EDGAR Style Dilution / Governance Modal */
#view-today .orig-pill {
  all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
  padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 600;
  background: #161a21; border: 1px solid #2e343e; color: #cfd3d8; white-space: nowrap;
}
#view-today .orig-pill:hover { border-color: #6e7681; color: #fff; }
#view-today .orig-pill.flag-warn { background: rgba(201,181,108,0.12); border-color: rgba(201,181,108,0.45); color: #d9c578; }
#view-today .orig-pill.flag-high { background: rgba(196,107,114,0.16); border-color: rgba(196,107,114,0.55); color: #df858c; }
#view-today .edgar-card-btn {
  all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;
  font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: 3px;
  background: #1b2028; border: 1px solid #353d49; color: #cfd3d8;
}
#view-today .edgar-card-btn:hover { background: #262c36; border-color: #6e7681; color: #fff; }
#view-today .ex-card.clickable-card { cursor: pointer; transition: border-color 0.12s; }
#view-today .ex-card.clickable-card:hover { border-color: #4b525e; }
#view-today .risk-hi { color: #d87a82 !important; }
#view-today .risk-mod { color: #d2bc6e !important; }
#view-today .risk-lo { color: #5ea87e !important; }

/* Full Modal Overlay */
#view-today .ex-modal-bg {
  position: fixed; inset: 0; z-index: 90; background: rgba(4,6,9,0.78);
  display: flex; align-items: center; justify-content: center; padding: 20px;
}
#view-today .ex-modal-bg[hidden] { display: none; }
#view-today .ex-modal {
  width: min(920px, 96vw); max-height: 88vh; display: flex; flex-direction: column;
  background: #0f1217; border: 1px solid #343c48; border-radius: 8px;
  box-shadow: 0 24px 64px rgba(0,0,0,0.78); overflow: hidden;
}
#view-today .ex-modal-hd {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 12px 16px; background: #141820; border-bottom: 1px solid #242a34; flex: 0 0 auto;
}
#view-today .ex-modal-tabs { display: flex; gap: 6px; padding: 8px 16px; background: #101318; border-bottom: 1px solid #1e232c; flex: 0 0 auto; }
#view-today .ex-modal-body { padding: 14px 16px; overflow: auto; flex: 1 1 auto; display: flex; flex-direction: column; gap: 12px; font-size: 12.5px; }
#view-today .ex-mgrid4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
#view-today .ex-mgrid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
#view-today .ex-mtile { background: #14181f; border: 1px solid #242a34; border-radius: 5px; padding: 9px 11px; }
#view-today .ex-mtile .k { display: block; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #8d949e; margin-bottom: 4px; }
#view-today .ex-mtile .v { font-size: 16px; font-weight: 700; color: #fff; }
#view-today .ex-mtile .s { display: block; font-size: 11px; color: #9aa1a9; margin-top: 3px; }
#view-today .ex-mtable { width: 100%; border-collapse: collapse; font-size: 12px; }
#view-today .ex-mtable th { text-align: left; font-size: 10.5px; text-transform: uppercase; color: #8d949e; padding: 6px 8px; border-bottom: 1px solid #262c36; font-weight: 600; }
#view-today .ex-mtable td { padding: 6px 8px; border-bottom: 1px solid #1a1f27; color: #d8dce2; vertical-align: top; }
#view-today .ex-flag-item { padding: 7px 10px; border-radius: 4px; font-size: 12px; font-weight: 500; margin-bottom: 5px; }
#view-today .ex-flag-item.high { background: rgba(196,107,114,0.14); border: 1px solid rgba(196,107,114,0.45); color: #e29197; }
#view-today .ex-flag-item.warn { background: rgba(201,181,108,0.12); border: 1px solid rgba(201,181,108,0.42); color: #d9c578; }
#view-today .ex-flag-item.info { background: rgba(140,162,190,0.10); border: 1px solid rgba(140,162,190,0.32); color: #a7b8cc; }
@media (max-width: 780px) { #view-today .ex-mgrid4, #view-today .ex-mgrid2 { grid-template-columns: 1fr 1fr; } }

/* 3-Column Execution Grid (Full-bleed: 300px | ~58% Chart | 360px Dossier) */
#view-today .ex-grid3 {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr) 360px;
  gap: 10px;
  flex: 1 1 0; min-height: 0;
}

/* Controls */
#view-today .chip {
  all: unset; cursor: pointer; background: #15181e; border: 1px solid #2c313a; color: #cfd3d8;
  border-radius: 4px; padding: 3px 8px; font-size: 11.5px; font-weight: 500; white-space: nowrap;
}
#view-today .chip:hover { border-color: #4b525e; }
#view-today .chip.on { background: #232830; border-color: #6e7681; color: #ffffff; font-weight: 600; }
#view-today .tag {
  display: inline-block; background: #1b1f26; border: 1px solid #2e343e; color: #aeb5bf;
  font-size: 10px; font-weight: 600; padding: 1px 5px; border-radius: 3px; line-height: 1.35; vertical-align: middle;
}
#view-today .tag.sec { background: #1d1b15; border-color: #4a4226; color: #c9b56c; }
#view-today .tag.bb { background: rgba(113,30,127,0.18); border-color: rgba(113,30,127,0.52); color: var(--bb-purple-hi); }
#view-today .tag.ema { background: rgba(201,140,50,0.14); border-color: rgba(201,140,50,0.42); color: var(--ema-gold); }
#view-today .tag.regsho { background: #1c181a; border-color: #5c353a; color: #df8c93; letter-spacing: 0.02em; }
#view-today .tag.exempt { background: #1b1a15; border-color: #594c26; color: #d6bf72; letter-spacing: 0.02em; }
#view-today .ex-sel, #view-today .ex-in {
  background: #15181e; border: 1px solid #2c313a; color: #e6e8ec; border-radius: 4px;
  padding: 3px 7px; font-size: 11.5px; outline: none; font-family: inherit;
}
#view-today .ex-in:focus { border-color: #8b949e; }

/* LEFT: Tape Rail */
#view-today .ex-rail { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
#view-today .ex-rail-hd { padding: 7px 8px; background: #0d1014; border-bottom: 1px solid #1e222a; display: flex; flex-direction: column; gap: 6px; flex: 0 0 auto; }
#view-today .ex-rail-row { display: flex; align-items: center; gap: 4px; }
#view-today .ex-rail-scroll { flex: 1 1 0; overflow: auto; }
#view-today .tape-row {
  display: flex; align-items: center; justify-content: space-between;
  padding: 7px 10px; border-bottom: 1px solid #181b21; cursor: pointer; font-size: 12.5px;
}
#view-today .tape-row:hover { background: rgba(255,255,255,0.035); }
#view-today .tape-row.gold-row { background: rgba(212,175,55,0.06); box-shadow: inset 2px 0 0 #b89b3b; }
#view-today .tape-row.sel-row { background: rgba(255,255,255,0.08) !important; box-shadow: inset 2px 0 0 #cfd3d8; }
#view-today .tape-row.gold-row.sel-row { background: rgba(212,175,55,0.12) !important; box-shadow: inset 2px 0 0 #b89b3b; }

/* CENTER: Massive Chart */
#view-today .ex-center { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
#view-today .ex-ch-hd {
  padding: 7px 12px; background: #0d1014; border-bottom: 1px solid #1e222a;
  display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; flex: 0 0 auto;
}
#view-today .ex-ch-leg {
  padding: 5px 12px; background: #07090b; border-bottom: 1px solid #1a1e25;
  display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; color: #9aa1a9; flex: 0 0 auto;
}
#view-today .td-chart { position: relative; flex: 1 1 0; min-height: 260px; background: #000000; overflow: hidden; }
#view-today .td-chart .chart-line-sma200 { display: none; }
#view-today .td-chart .chart-error, #view-today .td-chart .empty-state, #view-today .td-chart .loading-card { color: #9aa1a9; padding: 14px; font-size: 13px; }
#view-today .ex-range {
  padding: 8px 12px; border-top: 1px solid #1e222a; background: #0d1014; font-size: 11.5px; flex: 0 0 auto;
}
#view-today .range-bar { position: relative; height: 5px; background: #1c2028; border-radius: 3px; margin-top: 5px; }
#view-today .range-dot { position: absolute; top: -3.5px; width: 11px; height: 11px; border-radius: 50%; background: var(--ema-gold); border: 2px solid #0b0d10; transform: translateX(-50%); }

/* RIGHT: Cap-Aware Evidence Dossier */
#view-today .ex-dossier { display: flex; flex-direction: column; gap: 8px; min-height: 0; overflow: auto; padding-right: 2px; }
#view-today .ex-card { padding: 10px 11px; }
#view-today .box-hd { display: flex; justify-content: space-between; align-items: center; margin-bottom: 7px; }
#view-today .box-hd .tt { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #e6e8ec; }
#view-today .box-hd .sr { font-size: 10.5px; color: #8d949e; }
#view-today .prim-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
#view-today .prim-cell { background: #14171c; border: 1px solid #22262f; border-radius: 4px; padding: 6px 8px; }
#view-today .prim-cell.ema-box { border-left: 2px solid var(--ema-border); }
#view-today .prim-cell.bb-box { border-left: 2px solid var(--bb-purple); }
#view-today .prim-cell .k { display: block; font-size: 10.5px; color: #8d949e; margin-bottom: 2px; }
#view-today .prim-cell .v { font-size: 12.5px; font-weight: 700; color: #e6e8ec; }
#view-today .lad-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
#view-today .sec-link { color: #c9b56c; text-decoration: none; font-weight: 600; }
#view-today .sec-link:hover { text-decoration: underline; }
#view-today .arb-bar { display: flex; height: 6px; border-radius: 3px; overflow: hidden; background: #1d2129; margin: 5px 0 6px; }
#view-today .arb-b { background: #4cc38a; height: 100%; }
#view-today .arb-r { background: #e06c6c; height: 100%; }
#view-today .arb-track { position: relative; height: 6px; border-radius: 3px; background: linear-gradient(90deg, #c95860 0%, #3a404d 50%, #4cc38a 100%); margin: 6px 0 4px; }
#view-today .arb-needle { position: absolute; top: -3px; width: 10px; height: 12px; border-radius: 2px; background: #fff; border: 1.5px solid #0b0d10; transform: translateX(-50%); }
#view-today .arb-links { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 7px; }
#view-today .arb-lnk { display: inline-flex; align-items: center; padding: 3px 7px; border-radius: 3px; border: 1px solid #2b313d; background: #14171c; color: #cfd5de; font-size: 10.5px; font-weight: 600; text-decoration: none; }
#view-today .arb-lnk:hover { border-color: #c9b56c; color: #c9b56c; }
#view-today .ti-flash { border-color: #c9b56c !important; box-shadow: 0 0 0 1px rgba(201, 181, 108, 0.35); }
#view-today .gamma-card { padding: 8px 10px; }
#view-today .gamma-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
#view-today .gamma-cell { background: #14171c; border: 1px solid #22262f; border-radius: 4px; padding: 5px 6px; min-width: 0; }
#view-today .gamma-cell .k { display: block; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.03em; color: #8d949e; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#view-today .gamma-cell .v { display: block; font-size: 11.5px; font-weight: 700; color: #e6e8ec; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: nowrap; }
@media (max-width: 860px) {
  #view-today .ex-shell { height: auto !important; min-height: 0 !important; overflow: visible !important; }
  #view-today .ex-grid3 { display: flex !important; flex-direction: column !important; flex: none !important; height: auto !important; gap: 10px !important; }
  #view-today .ex-rail { max-height: 210px; min-height: 150px; flex: none !important; }
  #view-today .ex-center { overflow: visible !important; flex: none !important; height: auto !important; }
  #view-today .td-chart { min-height: 340px !important; height: 340px !important; flex: none !important; }
  #view-today .ex-dossier { overflow: visible !important; padding-right: 0; flex: none !important; height: auto !important; }
}
#view-today .gamma-cell .sub { display: block; font-size: 10px; color: #9aa1a9; margin-top: 1px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
#view-today .gamma-pos { color: #26c16a !important; }
#view-today .gamma-neg { color: #f23645 !important; }
#view-today .gamma-flip { color: #ff9800 !important; }
#view-today .edgar-excerpt { margin-top: 6px; padding: 6px 8px; background: #0f1217; border: 1px solid #252b35; border-left: 2px solid #ff9800; border-radius: 4px; font-size: 11px; line-height: 1.4; }
#view-today .edgar-exc-hd { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 3px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; }
#view-today .edgar-exc-lbl { color: #ff9800; font-weight: 700; }
#view-today .edgar-exc-q { color: #d8dce2; font-style: italic; }
#view-today .f4-bar { margin-top: 6px; padding: 5px 7px; background: #14171c; border: 1px solid #22262f; border-radius: 4px; font-size: 11px; line-height: 1.4; display: flex; flex-wrap: wrap; align-items: center; gap: 5px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
#view-today .f4-buy { color: #26c16a; font-weight: 700; }
#view-today .f4-sell { color: #f23645; font-weight: 700; }
#view-today .f4-10b51 { background: #1a1e26; border-color: #3a4250; color: #9aa8bd; font-size: 9.5px; letter-spacing: 0.02em; }
#view-today .f4-pill-buy { background: rgba(38,193,106,0.14); border-color: rgba(38,193,106,0.45); color: #26c16a; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
#view-today .f4-pill-sell { background: rgba(242,54,69,0.14); border-color: rgba(242,54,69,0.45); color: #f23645; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }

@media (max-width: 1180px) {
  #view-today .ex-shell { height: auto; overflow: visible; }
  #view-today .ex-grid3 { grid-template-columns: 1fr; }
  #view-today .ex-rail-scroll { max-height: 300px; }
  #view-today .td-chart { min-height: 340px; }
}
`;

if (hasDom) {
  const $ = (id) => document.getElementById(id);
  const S = {
    loaded: false, sys: 'SC', side: 'ALL', sort: 'absX', q: '', floor1M: false, mlFull: true, sel: null,
    activeGroupId: null, rotOpen: false, rotGroups: [],
    mr: null, enrich: null, cons: null, econ: null, spreads: null, sec: null, halts: null, bg: null, themes: null, regshoEx: null, gamma: null, gammaPromise: null,
    rows: [], mlUniverse: [], live: new Map(), news: [], das: undefined,
    sqCache: new Map(), sqPending: new Set(), sqActiveDate: null, pendingFocusDate: null,
    edgarCache: new Map(), edgarPending: new Set(), socialCache: new Map(), socialPending: new Set(),
    tiLookup: false, tiSyncOn: true, tiSyncConnected: false, tiLastSeq: 0, modalOpen: false, modalTab: 'dilution',
    chartFor: null, chartAt: 0, chartTfDrawn: null, mounted: false, feedsP: null,
  };
  try {
    const sy = window.localStorage.getItem(SYS_STORE);
    if (['SC', 'ML'].includes(sy)) S.sys = sy;
    S.floor1M = window.localStorage.getItem(FLOOR_STORE) === '1';
  } catch {}

  const fetchJson = async (path) => { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${path} ${r.status}`); return r.json(); };
  const radar = () => (typeof window.radarToday === 'function' ? window.radarToday() : null);

  function syncFromBoard() {
    const b = radar();
    if (!b) return;
    S.live = new Map((b.rows || []).filter((r) => r && r.ticker && fin(r.price) != null).map((r) => [String(r.ticker).toUpperCase(), r]));
    S.news = Array.isArray(b.news) ? b.news : [];
    S.das = b.das === undefined ? S.das : b.das;
  }

  async function loadFeeds() {
    const jobs = [
      ['enrich', './data/watchlist-enrich.json'],
      ['mr', './data/mrmap.json', (j) => decodeMr(j)],
      ['cons', './data/earnings-consensus.json'],
      ['econ', './data/econ-calendar.json'],
      ['spreads', './data/spreads.json'],
      ['sec', './data/sec-filings.json', (j) => indexSecFilings(j)],
      ['halts', './data/halts.json', (j) => indexHalts(j)],
      ['bg', './data/breadth-groups.json'],
      ['themes', './data/themes-matrix.json'],
      ['shortInt', './data/short-interest.json', (j) => new Map((j?.rows || []).map((r) => [String(r.ticker || '').toUpperCase(), r]))],
      ['regshoEx', './data/regsho-exempt.json', (j) => indexRegShoExempt(j)],
    ];
    await Promise.all(jobs.map(async ([key, path, fn]) => {
      try { const j = await fetchJson(path); S[key] = fn ? fn(j) : j; } catch {}
    }));
    S.rows = (S.enrich?.rows || []).map((r) => {
      const m = S.mr?.by?.get(r.t);
      const cap = r.capM ?? m?.cap ?? null;
      const tier = capTier(cap, r.bkt || m?.bkt);
      const avgSh = estAvgShares(r, r.c);
      const ext = !!(m && isExtreme(m, r.x8));
      const days = fin(r.streak);
      const streakLbl = days != null ? (r.side === 'down' ? `DN ${days}` : `UP ${days}`) : '—';
      return {
        ...r, cap, tier, sc: tier === 'SC', avgSh, thin: avgSh != null && avgSh < MIN_SHARES,
        pc: fin(m?.pc), lo: fin(m?.lo), hi: fin(m?.hi), h52: fin(m?.h52), l52: fin(m?.l52),
        vwp: fin(m?.vwp), z20: fin(m?.z20), secName: m?.secName || null, indName: m?.indName || null,
        ext, days, streakLbl, dil: S.enrich?.dilMap?.[r.t] || null,
      };
    });
    // Build full ML/LC universe (all MID + LARGE stocks from mrmap.json, merged with scan enrichment)
    const scanBy = new Map(S.rows.map((r) => [r.t, r]));
    const mlMap = new Map();
    for (const r of S.rows) if (!r.sc) mlMap.set(r.t, r);
    for (const m of (S.mr?.by?.values() || [])) {
      const tier = capTier(m.cap, m.bkt);
      if (tier === 'SC' || mlMap.has(m.t)) continue;
      if (fin(m.c) == null || m.c < MIN_PRICE) continue;
      const avgSh = estAvgShares(m, m.c);
      const x8 = fin(m.x);
      mlMap.set(m.t, {
        t: m.t, name: m.name || '', bkt: m.bkt, cap: fin(m.cap), tier, sc: false,
        side: (x8 ?? 0) >= 0 ? 'up' : 'down',
        c: fin(m.c), d1: fin(m.d1), d3: null, d5: fin(m.d5),
        e8: fin(m.e8), atr: fin(m.atr), x8, e8p: fin(m.e8p),
        rsi14: null, rvol: null, streakLbl: '—', days: null,
        avgSh, thin: avgSh != null && avgSh < MIN_SHARES,
        pc: fin(m.pc), lo: fin(m.lo), hi: fin(m.hi), h52: fin(m.h52), l52: fin(m.l52),
        vwp: fin(m.vwp), z20: fin(m.z20), secName: m.secName || null, indName: m.indName || null,
        ext: isExtreme(m, x8), dil: S.enrich?.dilMap?.[m.t] || null, fromFullMr: true,
      });
    }
    S.mlUniverse = [...mlMap.values()];
    buildRotGroups();
  }

  // Last 3 completed small-cap squeezes (>= +40% low-to-peak run followed by >= 20% fade or 5+ bars post-peak)
  function detectLastSqueezes(rawBars, maxN = 3) {
    const bars = normalizeBars(rawBars);
    if (bars.length < 10) return { squeezes: [], barsCount: bars.length };
    const found = [];
    let i = 0;
    while (i < bars.length - 3) {
      // Find local base low over 5-bar lookback and peak within next 15 bars
      let baseIdx = i, baseLow = bars[i].l;
      let peakIdx = i, peakHigh = bars[i].h;
      const winEnd = Math.min(bars.length - 1, i + 15);
      for (let j = i + 1; j <= winEnd; j++) {
        if (bars[j].h > peakHigh) { peakHigh = bars[j].h; peakIdx = j; }
        if (bars[j].l < baseLow && peakIdx === i) { baseLow = bars[j].l; baseIdx = j; }
      }
      const runPct = baseLow > 0 ? ((peakHigh / baseLow) - 1) * 100 : 0;
      if (runPct >= 40 && peakIdx > baseIdx && peakIdx < bars.length - 2) {
        // Measure fade over next 10 sessions after peak
        const fadeEnd = Math.min(bars.length - 1, peakIdx + 10);
        let postLow = bars[peakIdx + 1].l;
        for (let k = peakIdx + 1; k <= fadeEnd; k++) if (bars[k].l < postLow) postLow = bars[k].l;
        const fadePct = peakHigh > 0 ? ((postLow / peakHigh) - 1) * 100 : 0;
        if (fadePct <= -15 || fadeEnd - peakIdx >= 5) {
          found.push({
            baseDate: dayKey(bars[baseIdx].t),
            date: dayKey(bars[peakIdx].t),
            runPct,
            fadePct,
            days: Math.max(1, peakIdx - baseIdx + 1),
          });
          i = fadeEnd + 1;
          continue;
        }
      }
      i += 1;
    }
    const last = found.slice(-maxN).reverse();
    const avg = (fn) => (last.length ? last.reduce((s, x) => s + fn(x), 0) / last.length : null);
    return { squeezes: last, avgRun: avg((x) => x.runPct), avgFade: avg((x) => x.fadePct), avgDays: avg((x) => x.days), barsCount: bars.length };
  }

  // Compute 52-week high/low, 3d%, RSI 14, BB 20,2, streak, AND last 5 squeezes directly from daily bars
  function computeDailyMetrics(rawBars) {
    const bars = normalizeBars(rawBars);
    const sq = detectLastSqueezes(bars, 5);
    if (!bars.length) return { ...sq, h52: null, l52: null };
    const win52 = bars.slice(-252);
    const h52 = Math.max(...win52.map((b) => b.h));
    const l52 = Math.min(...win52.map((b) => b.l));
    const closes = bars.map((b) => b.c);
    const last = bars.at(-1);
    const d3 = bars.length >= 4 && bars.at(-4).c > 0 ? ((last.c / bars.at(-4).c) - 1) * 100 : null;
    const rsi14 = wilderRsi(closes, 14);
    let bbu = null, bbl = null, bbm = null, z20 = null, bbOut = null;
    if (closes.length >= 20) {
      const w20 = closes.slice(-20);
      bbm = w20.reduce((a, b) => a + b, 0) / 20;
      const sd = Math.sqrt(w20.reduce((a, b) => a + (b - bbm) ** 2, 0) / 20);
      bbu = bbm + 2 * sd; bbl = bbm - 2 * sd;
      z20 = sd > 0 ? (last.c - bbm) / sd : null;
      if (last.c > bbu && bbu > 0) bbOut = ((last.c / bbu) - 1) * 100;
      else if (last.c < bbl && bbl > 0) bbOut = ((last.c / bbl) - 1) * 100;
    }
    let streak = 0, side = null;
    if (bars.length >= 2) {
      const up = bars.at(-1).c >= bars.at(-2).c;
      side = up ? 'up' : 'down';
      for (let i = bars.length - 1; i >= 1; i--) {
        if ((bars[i].c >= bars[i - 1].c) === up) streak++;
        else break;
      }
    }
    const vols = bars.slice(-21, -1).map((b) => b.v).filter((v) => v != null && v > 0);
    const avgV20 = vols.length >= 5 ? vols.reduce((a, b) => a + b, 0) / vols.length : null;
    const rvol = avgV20 && last.v != null ? last.v / avgV20 : null;
    return { ...sq, h52, l52, d3, rsi14, bbu, bbl, bbm, z20, bbOut, streak, side, rvol };
  }

  function ensureDailyMetrics(t) {
    if (!t || S.sqCache.has(t) || S.sqPending.has(t) || typeof window.radarFetchBars !== 'function') return;
    S.sqPending.add(t);
    window.radarFetchBars(t, 'D').then((raw) => {
      S.sqCache.set(t, computeDailyMetrics(raw));
      if (S.sel === t) paintCenterAndDossier();
    }).catch(() => {
      S.sqCache.set(t, { squeezes: [], err: true });
      if (S.sel === t) paintCenterAndDossier();
    }).finally(() => { S.sqPending.delete(t); });
  }

  function ensureGamma() {
    if (S.gamma || S.gammaPromise) return S.gamma;
    S.gammaPromise = fetchJson('./data/gamma.json')
      .then((j) => { S.gamma = indexGamma(j); if (S.sel) paintCenterAndDossier(); })
      .catch(() => { S.gamma = indexGamma(null); });
    return null;
  }

  const riskCls = (lvl) => {
    const s = String(lvl || '').toUpperCase();
    if (s.startsWith('HIGH')) return 'risk-hi';
    if (s.startsWith('MOD')) return 'risk-mod';
    if (s.startsWith('LOW') || s === 'NONE') return 'risk-lo';
    return 'mu';
  };

  function ensureHeadlines(t) {
    if (!t) return null;
    const ch = String(t).charAt(0).toUpperCase();
    const shard = /^[A-Z]$/.test(ch) ? ch : '0';
    if (!S.hlShards) S.hlShards = new Map();
    if (!S.hlPending) S.hlPending = new Set();
    if (S.hlShards.has(shard)) return S.hlShards.get(shard).get(t) || [];
    if (!S.hlPending.has(shard)) {
      S.hlPending.add(shard);
      fetchJson(`./data/headlines/${shard}.json`).then((j) => {
        const m = new Map();
        for (const row of (j?.rows || [])) {
          const sym = String(row?.ticker || '').toUpperCase();
          if (sym) m.set(sym, (row.items || []).filter((it) => !it.ad));
        }
        S.hlShards.set(shard, m);
        if (S.sel && (S.sel.charAt(0).toUpperCase() === shard || (shard === '0' && !/^[A-Z]$/.test(S.sel.charAt(0).toUpperCase())))) paintCenterAndDossier();
      }).catch(() => {
        S.hlShards.set(shard, new Map());
      }).finally(() => { S.hlPending.delete(shard); });
    }
    return null;
  }

  function ensureEdgarDossier(t, capM, price) {
    if (!t || S.edgarCache.has(t) || S.edgarPending.has(t)) return;
    S.edgarPending.add(t);
    const isLocal = typeof window !== 'undefined' && ['127.0.0.1', 'localhost'].includes(window.location.hostname);
    const qs = `ticker=${encodeURIComponent(t)}${capM != null ? `&capM=${encodeURIComponent(capM)}` : ''}${price != null ? `&price=${encodeURIComponent(price)}` : ''}`;
    const sb = typeof window !== 'undefined' && typeof window.radarSupabaseConfig === 'function' ? window.radarSupabaseConfig() : null;

    const tryCloud = sb?.url && sb?.key
      ? fetch(`${sb.url}/functions/v1/desk-dossier?action=edgar&${qs}`, {
          cache: 'no-store',
          headers: { apikey: sb.key, Authorization: `Bearer ${sb.key}` },
        }).then((r) => {
          if (!r.ok) throw new Error(`Cloud EDGAR HTTP ${r.status}`);
          return r.json();
        })
      : Promise.reject(new Error('Supabase config missing'));

    const req = isLocal
      ? tryCloud.catch(() => fetch(`http://127.0.0.1:8782/api/edgar-dossier?${qs}`, { cache: 'no-store' }).then((r) => r.json()))
      : tryCloud;

    req
      .then((j) => {
        S.edgarCache.set(t, j);
        if (S.sel === t) { paintCenterAndDossier(); if (S.modalOpen) paintModal(); }
      })
      .catch((e) => {
        S.edgarCache.set(t, { ticker: t, error: String(e?.message || 'SEC EDGAR lookup unavailable') });
        if (S.sel === t) { paintCenterAndDossier(); if (S.modalOpen) paintModal(); }
      })
      .finally(() => { S.edgarPending.delete(t); });
  }

  function ensureSocialDossier(t) {
    if (!t || S.socialCache.has(t) || S.socialPending.has(t)) return;
    S.socialPending.add(t);
    const isLocal = typeof window !== 'undefined' && ['127.0.0.1', 'localhost'].includes(window.location.hostname);
    const qs = `ticker=${encodeURIComponent(t)}`;
    const sb = typeof window !== 'undefined' && typeof window.radarSupabaseConfig === 'function' ? window.radarSupabaseConfig() : null;
    const tryCloud = sb?.url && sb?.key
      ? fetch(`${sb.url}/functions/v1/desk-dossier?action=social-ticker&${qs}`, {
          cache: 'no-store',
          headers: { apikey: sb.key, Authorization: `Bearer ${sb.key}` },
        }).then((r) => { if (!r.ok) throw new Error(`Social HTTP ${r.status}`); return r.json(); })
      : Promise.reject(new Error('Supabase config missing'));
    const req = isLocal
      ? tryCloud.catch(() => fetch(`http://127.0.0.1:8782/api/social-ticker?${qs}`, { cache: 'no-store' }).then((r) => r.json()))
      : tryCloud;
    req
      .then((j) => { S.socialCache.set(t, j); if (S.sel === t) paintCenterAndDossier(); })
      .catch((e) => { S.socialCache.set(t, { ticker: t, error: String(e?.message || 'Social check unavailable') }); if (S.sel === t) paintCenterAndDossier(); })
      .finally(() => { S.socialPending.delete(t); });
  }

  function sectorIntelFor(t, secName, indName, stockD5) {
    const etfs = S.bg?.leaders?.sector_etfs || S.bg?.tape?.sector_etfs || [];
    const spy = (S.bg?.tape?.indexes || []).find((x) => x.t === 'SPY');
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
    let etf = null, rank = null;
    if (secName && etfs.length) {
      const target = norm(secName);
      const sorted = etfs.slice().sort((a, b) => (fin(b.d5) ?? -999) - (fin(a.d5) ?? -999));
      const idx = sorted.findIndex((e) => {
        const en = norm(e.name);
        return en === target || en.includes(target) || target.includes(en) ||
          (target.includes('tech') && e.t === 'XLK') ||
          (target.includes('health') && e.t === 'XLV') ||
          (target.includes('comm') && e.t === 'XLC') ||
          (target.includes('finan') && e.t === 'XLF') ||
          (target.includes('industr') && e.t === 'XLI') ||
          (target.includes('energy') && e.t === 'XLE') ||
          (target.includes('discret') && e.t === 'XLY') ||
          (target.includes('staple') && e.t === 'XLP') ||
          (target.includes('mater') && e.t === 'XLB') ||
          (target.includes('util') && e.t === 'XLU') ||
          (target.includes('real') && e.t === 'XLRE');
      });
      if (idx >= 0) { etf = sorted[idx]; rank = idx + 1; }
    }
    const themeHit = (S.themes?.themes || []).find((th) => (th.members || []).some((m) => String(m.t || '').toUpperCase() === t)) || null;
    const bgGroup = themeHit
      ? (S.bg?.groups || []).find((g) => norm(g.group) === norm(themeHit.name))
      : null;
    let indStats = null;
    if (indName && S.mr?.by?.size) {
      const peers = [];
      for (const row of S.mr.by.values()) if (row.indName === indName) peers.push(row);
      if (peers.length >= 2) {
        const above8 = peers.filter((p) => fin(p.x) != null && p.x > 0).length;
        const d5s = peers.map((p) => fin(p.d5)).filter((v) => v != null).sort((a, b) => a - b);
        const med5 = d5s.length ? d5s[Math.floor(d5s.length / 2)] : null;
        indStats = { n: peers.length, above8, above8Pct: (above8 / peers.length) * 100, med5 };
      }
    }
    const secVsSpy5 = etf && fin(etf.d5) != null && fin(spy?.d5) != null ? etf.d5 - spy.d5 : null;
    const stockVsSec5 = etf && fin(etf.d5) != null && fin(stockD5) != null ? stockD5 - etf.d5 : null;
    return { secName, indName, etf, rank, totalSectors: etfs.length || 11, secVsSpy5, stockVsSec5, themeHit, bgGroup, indStats };
  }

  async function jumpToSqueeze(isoDate) {
    const host = $('tdChart'); if (!host || !S.sel || !isoDate) return;
    const sqItem = (S.sqCache.get(S.sel)?.squeezes || []).find((s) => s.date === isoDate);
    const hl = sqItem ? { fromDate: sqItem.baseDate, toDate: sqItem.date, label: `SQUEEZE ${pct(sqItem.runPct, 0)} · ${sqItem.days}d` } : null;
    S.sqActiveDate = isoDate;
    S.pendingFocusDate = { date: isoDate, hl };
    document.querySelectorAll('#exDossier [data-sq-date]').forEach((el) => el.classList.toggle('sq-active', el.dataset.sqDate === isoDate));
    if (chartTf() !== 'D' && typeof window.radarSetChartTf === 'function') {
      window.radarSetChartTf('D');
      return;
    }
    if (S.chartFor !== S.sel || S.chartTfDrawn !== 'D') {
      await paintChart(true);
    } else {
      focusDate(host, isoDate, 45, hl);
      S.pendingFocusDate = null;
    }
  }

  function buildRotGroups() {
    const groups = [];
    const seen = new Set();
    const cleanSyms = (arr) => [...new Set(arr.map((x) => String(x || '').trim().toUpperCase()).filter((x) => /^[A-Z][A-Z0-9.\-]{0,7}$/.test(x)))];
    for (const c of S.enrich?.clusters || []) {
      const dir = (c.rs === 'RS' || (c.tag || '').includes('UP')) ? 'RS' : 'RW';
      const mems = cleanSyms(String(c.sample || '').split(','));
      const id = `clu:${c.group}`;
      if (seen.has(id) || !mems.length) continue;
      seen.add(id);
      groups.push({ id, dir, src: 'Cluster', name: c.group, count: c.n || mems.length, metric: c.medAtr, d5: c.med5d, streak: c.streak, members: mems });
    }
    const themes = (S.themes?.themes || []).slice().sort((a, b) => Math.abs(b.x || 0) - Math.abs(a.x || 0));
    for (const th of themes) {
      const dir = (th.x ?? th.d1 ?? 0) >= 0 ? 'RS' : 'RW';
      const mems = cleanSyms((th.members || []).map((m) => m.t));
      const id = `thm:${th.name}`;
      if (seen.has(id) || !mems.length) continue;
      seen.add(id);
      groups.push({ id, dir, src: 'Theme', name: th.name, count: mems.length, metric: pct(th.x ?? th.d1, 1) + ' vs IWM', d5: pct(th.d5, 1), streak: th.why?.text || '', members: mems });
    }
    S.rotGroups = groups;
  }

  function paintRotation() {
    const rsLane = $('exRotRs'), rwLane = $('exRotRw'), expBtn = $('exRotExp');
    const rsList = S.rotGroups.filter((g) => g.dir === 'RS');
    const rwList = S.rotGroups.filter((g) => g.dir === 'RW');
    const pill = (g) => `<button type="button" class="ex-rot-pill ${S.activeGroupId === g.id ? 'active' : ''}" data-grp="${esc(g.id)}" title="${esc(g.members.join(', '))} · 5d ${esc(g.d5)}"><b style="color:#fff">${esc(g.name)}</b><span class="mu2">(${g.count})</span><span class="${g.dir === 'RS' ? 'pos' : 'neg'}">${esc(g.metric)}</span></button>`;
    if (rsLane) rsLane.innerHTML = `<span class="ex-rs">RS</span>${rsList.map(pill).join('') || '<span class="mu2">None</span>'}`;
    if (rwLane) rwLane.innerHTML = `<span class="ex-rw">RW</span>${rwList.map(pill).join('') || '<span class="mu2">None</span>'}`;
    if (expBtn) { expBtn.textContent = S.rotOpen ? 'Close ▴' : 'Expand ▾'; expBtn.classList.toggle('on', S.rotOpen); }

    const dr = $('exRotDrawer');
    if (dr) {
      dr.hidden = !S.rotOpen;
      if (S.rotOpen) {
        const col = (title, cls, list) => `<div>
          <div class="box-hd"><span class="tt ${cls}">${title} (${list.length})</span><span class="sr">Click group to load left tape</span></div>
          ${list.map((g) => `<div class="ex-rd-card">
            <div class="ex-rd-hd" data-grp="${esc(g.id)}">
              <span><b style="color:#fff">${esc(g.name)}</b> <span class="tag">${esc(g.src)}</span> <span class="mu2">(${g.count})</span></span>
              <span class="tabular ${cls}" style="font-size:12px;font-weight:600">${esc(g.metric)} · 5d ${esc(g.d5)}</span>
            </div>
            <div class="ex-rd-chips">${g.members.map((sym) => `<button type="button" class="chip" data-t="${esc(sym)}" data-from-grp="${esc(g.id)}">${esc(sym)}</button>`).join('')}</div>
          </div>`).join('')}
        </div>`;
        dr.innerHTML = col('RS · Relative Strength Leaders', 'pos', rsList) + col('RW · Relative Weakness Laggards', 'neg', rwList);
      }
    }
  }

  function rowForSymbol(sym) {
    const hit = S.rows.find((r) => r.t === sym);
    if (hit) return hit;
    const m = S.mr?.by?.get(sym);
    const live = S.live.get(sym);
    const cap = m?.cap ?? null;
    const tier = capTier(cap, m?.bkt);
    const avgSh = estAvgShares(m, live?.price ?? m?.c);
    return {
      t: sym, name: m?.name || '', side: (m?.x ?? 0) >= 0 ? 'up' : 'down',
      c: fin(live?.price) ?? fin(m?.c), d1: fin(live?.change_pct) ?? fin(m?.d1), d3: null, d5: fin(m?.d5),
      e8: fin(m?.e8), atr: fin(m?.atr), x8: fin(m?.x), e8p: fin(m?.e8p),
      rsi14: null, rvol: null, streakLbl: '—', days: null, cap, tier, sc: tier === 'SC',
      avgSh, thin: avgSh != null && avgSh < MIN_SHARES,
      pc: fin(m?.pc), lo: fin(m?.lo), hi: fin(m?.hi), h52: fin(m?.h52), l52: fin(m?.l52),
      vwp: fin(m?.vwp), z20: fin(m?.z20), secName: m?.secName || null, indName: m?.indName || null,
      ext: !!(m && isExtreme(m, m.x)), dil: S.enrich?.dilMap?.[sym] || null,
    };
  }

  function filteredRows() {
    if (S.activeGroupId) {
      const grp = S.rotGroups.find((g) => g.id === S.activeGroupId);
      if (grp) {
        let list = grp.members.map(rowForSymbol);
        if (S.q) { const q = S.q.toUpperCase(); list = list.filter((r) => r.t.includes(q)); }
        return list;
      }
    }
    let list = S.sys === 'SC'
      ? S.rows.filter((r) => r.sc)
      : (S.mlFull && S.mlUniverse.length ? S.mlUniverse.slice() : S.rows.filter((r) => !r.sc));
    if (S.side === 'UP') list = list.filter((r) => r.side === 'up');
    if (S.side === 'DOWN') list = list.filter((r) => r.side === 'down');
    if (S.floor1M) list = list.filter((r) => !r.thin);
    if (S.q) { const q = S.q.toUpperCase(); list = list.filter((r) => r.t.includes(q) || (r.name || '').toUpperCase().includes(q)); }
    const cmp = {
      absX: (a, b) => Math.abs(b.x8 || 0) - Math.abs(a.x8 || 0),
      rsi: (a, b) => Math.abs((b.rsi14 ?? 50) - 50) - Math.abs((a.rsi14 ?? 50) - 50),
      streak: (a, b) => (b.days || 0) - (a.days || 0),
      volX: (a, b) => (b.rvol || 0) - (a.rvol || 0),
    }[S.sort] || ((a, b) => Math.abs(b.x8 || 0) - Math.abs(a.x8 || 0));
    return list.sort(cmp);
  }

  function paintTape() {
    document.querySelectorAll('#view-today [data-sys]').forEach((b) => b.classList.toggle('on', !S.activeGroupId && b.dataset.sys === S.sys));
    document.querySelectorAll('#view-today [data-side]').forEach((b) => b.classList.toggle('on', b.dataset.side === S.side));
    const fl = $('exFloor'); if (fl) fl.classList.toggle('on', S.floor1M);
    const uni = $('exMlScope');
    if (uni) {
      uni.hidden = S.sys !== 'ML' || !!S.activeGroupId;
      uni.classList.toggle('on', S.mlFull);
      uni.textContent = S.mlFull ? `Full (${S.mlUniverse.length})` : 'Scan';
    }
    const gb = $('exGrpBar');
    if (gb) {
      const grp = S.activeGroupId ? S.rotGroups.find((g) => g.id === S.activeGroupId) : null;
      gb.hidden = !grp;
      if (grp) {
        gb.innerHTML = `<span><span class="${grp.dir === 'RS' ? 'ex-rs' : 'ex-rw'}" style="margin-right:5px">${grp.dir}</span><b style="color:#fff">${esc(grp.name)}</b> <span class="mu2">(${grp.members.length})</span></span><button type="button" class="chip" id="exGrpClr">× Back</button>`;
      }
    }

    const allList = filteredRows();
    const list = allList.slice(0, 150);
    const host = $('exTape'); if (!host) return;
    if (!S.loaded) { host.innerHTML = `<div class="mu2" style="padding:14px;font-size:12px">Loading tape…</div>`; return; }
    if (!list.length) { host.innerHTML = `<div class="mu2" style="padding:14px;font-size:12px">No tickers match.</div>`; return; }

    host.innerHTML = list.map((r) => {
      const showDil = r.tier === 'SC' || r.tier === 'MC';
      const filings = showDil ? (S.sec?.by?.get(r.t) || []) : [];
      const secTag = filings.length
        ? `<span class="tag sec" style="margin-left:4px">${esc(filings[0].form)}</span>`
        : (showDil && r.dil ? `<span class="tag" style="margin-left:4px">DIL</span>` : '');
      const rsEx = regShoExemptBadges(r.t, S.regshoEx);
      const rsExTags = rsEx.badges.map((b) => `<span class="tag ${b.cls}" style="margin-left:4px" title="${esc(b.title)}">${esc(b.shortLabel)}</span>`).join('');
      const thinTag = r.thin ? `<span class="tag" style="margin-left:4px;color:#cf8c91">&lt;1M</span>` : '';
      const subBits = [];
      if (r.streakLbl && r.streakLbl !== '—') subBits.push(`<span class="${r.side === 'down' ? 'stk-dn' : r.side === 'up' ? 'stk-up' : ''}">${esc(r.streakLbl)}</span>`);
      if (r.rsi14 != null) subBits.push(`RSI ${Math.round(r.rsi14)}`);
      if (r.rvol != null) subBits.push(`RVOL ${r.rvol.toFixed(1)}×`);
      if (!subBits.length) subBits.push(`${esc(r.secName || r.tier)} · ${capf(r.cap)}`);
      return `<div class="tape-row ${r.ext ? 'gold-row' : ''} ${r.t === S.sel ? 'sel-row' : ''}" data-t="${r.t}" tabindex="-1">
        <div>
          <b style="color:#fff">${r.t}</b>${secTag}${rsExTags}${thinTag}
          <div class="mu2" style="font-size:11px;margin-top:2px">${subBits.join(' · ')}</div>
        </div>
        <div style="text-align:right">
          <div class="ema-c" style="font-weight:700">${xa(r.x8)}</div>
          <div class="${ud(r.d1)}" style="font-size:11px;margin-top:2px">${pct(r.d1, 1)}</div>
        </div>
      </div>`;
    }).join('') + (allList.length > list.length ? `<div class="mu2" style="padding:8px 10px;font-size:11px;text-align:center">Showing top ${list.length} of ${allList.length} — use Find… to jump to any name</div>` : '');
  }

  function paintCenterAndDossier() {
    const t = S.sel; if (!t) return;
    const r = S.rows.find((x) => x.t === t) || S.mlUniverse.find((x) => x.t === t);
    const m = S.mr?.by?.get(t);
    ensureDailyMetrics(t);
    const dm = S.sqCache.get(t);
    const price = r?.c ?? m?.c ?? fin(S.live.get(t)?.price);
    const d1 = r?.d1 ?? m?.d1 ?? fin(S.live.get(t)?.change_pct);
    const d3 = r?.d3 ?? dm?.d3 ?? null;
    const d5 = r?.d5 ?? m?.d5;
    const e8 = r?.e8 ?? m?.e8;
    const x8 = r?.x8 ?? m?.x;
    const e8p = r?.e8p ?? m?.e8p;
    const atr = r?.atr ?? m?.atr;
    const cap = r?.cap ?? m?.cap;
    const offWatch = !r && !m;
    const tier = r?.tier ?? (cap == null && !m?.bkt ? 'SC' : capTier(cap, m?.bkt));
    const avgSh = r?.avgSh ?? estAvgShares(m, price);
    const thin = avgSh != null && avgSh < MIN_SHARES;
    const rsiVal = r?.rsi14 ?? dm?.rsi14 ?? null;
    const rvolVal = r?.rvol ?? dm?.rvol ?? null;
    const stkSide = r?.streakLbl && r.streakLbl !== '—' ? r.side : dm?.side;
    const stkLbl = r?.streakLbl && r.streakLbl !== '—' ? r.streakLbl : (dm?.streak ? (dm.side === 'down' ? `DN ${dm.streak}` : `UP ${dm.streak}`) : '—');

    // Bollinger Band expanded primitives (ALWAYS PURPLE)
    const bbu = fin(r?.bbu ?? dm?.bbu), bbl = fin(r?.bbl ?? dm?.bbl), bbm = fin(r?.bbm ?? dm?.bbm);
    const bbOut = fin(r?.bbOut ?? dm?.bbOut), z20 = fin(r?.z20 ?? m?.z20 ?? dm?.z20);
    let bbState = 'INSIDE';
    if (price != null && bbu != null && price > bbu) bbState = 'OUTSIDE UPPER';
    else if (price != null && bbl != null && price < bbl) bbState = 'OUTSIDE LOWER';
    else if (bbOut != null && bbOut > 0) bbState = (x8 >= 0 ? 'OUTSIDE UPPER' : 'OUTSIDE LOWER');
    else if (z20 != null && Math.abs(z20) >= 2) bbState = z20 > 0 ? 'OUTSIDE UPPER' : 'OUTSIDE LOWER';
    const bbWidthPct = bbu != null && bbl != null && bbm > 0 ? ((bbu - bbl) / bbm) * 100 : null;

    // Center header + clickable Country of Origin Flag Pill + readout bar
    ensureEdgarDossier(t, cap, price);
    ensureSocialDossier(t);
    const ed = S.edgarCache.get(t);
    const soc = S.socialCache.get(t);
    if ($('exSym')) $('exSym').textContent = t;
    if ($('exTier')) $('exTier').textContent = offWatch ? `${tier} · TI LOOKUP` : `${tier}${r?.bkt ? ' · ' + r.bkt : ''}`;
    const origEl = $('exOriginPill');
    if (origEl) {
      if (ed && !ed.error && ed.origin) {
        const o = ed.origin;
        const hiFlag = (o.flags || []).some((f) => f.level === 'high');
        const warnFlag = (o.flags || []).some((f) => f.level === 'warn');
        const warnTag = o.prcHkVieDisclosure && o.hq?.isUS
          ? ' ⚠ PRC/VIE'
          : (hiFlag ? ' ⚠ CHECK' : (warnFlag && tier === 'SC' ? ' ⚠' : ''));
        origEl.hidden = false;
        origEl.className = `orig-pill ${hiFlag ? 'flag-high' : (warnFlag ? 'flag-warn' : '')}`;
        origEl.textContent = `${o.code}${warnTag}`;
        origEl.title = `${o.label} · Click for Officers, Board of Directors & Origin Checks`;
      } else if (S.edgarPending.has(t)) {
        origEl.hidden = false;
        origEl.className = 'orig-pill';
        origEl.textContent = '🌐 SEC…';
        origEl.title = 'Checking SEC EDGAR origin & board…';
      } else {
        origEl.hidden = true;
      }
    }
    const rsEx = regShoExemptBadges(t, S.regshoEx);
    const rsExEl = $('exRegShoBadges');
    if (rsExEl) {
      if (rsEx.badges.length) {
        rsExEl.hidden = false;
        rsExEl.innerHTML = rsEx.badges.map((b) => `<span class="tag ${b.cls}" title="${esc(b.title)}">${esc(b.label)}</span>`).join('');
      } else {
        rsExEl.hidden = true;
        rsExEl.innerHTML = '';
      }
    }
    if ($('exName')) $('exName').textContent = r?.name || m?.name || ed?.companyName || ed?.name || '';
    if ($('exRead')) $('exRead').innerHTML = `<b style="color:#fff">${px(price)}</b> · <span class="${ud(d1)}">${pct(d1, 1)}</span> · <span class="${ud(d5)}">${pct(d5, 1)} 5d</span>`;
    if ($('exLeg')) {
      $('exLeg').innerHTML =
        `<span>EMA 8 <b class="ema-c">${px(e8)}</b> <span class="ema-c">(${xa(x8)})</span></span>` +
        `<span>BB 20,2 <b class="bb-c">${bbu != null && bbl != null ? px(bbl) + '–' + px(bbu) : '20,2'}</b> <span class="bb-c">(${bbState})</span></span>` +
        `<span>RSI 14 <b style="color:#fff">${rsiVal != null ? rsiVal.toFixed(1) : 'n/a'}</b></span>`;
    }

    // Center bottom 2-Yr Stretch Range Gauge (hide when n/a to give chart extra vertical room)
    const rngEl = $('exRange');
    if (rngEl) {
      const lo = fin(r?.lo ?? m?.lo), hi = fin(r?.hi ?? m?.hi);
      if (lo == null && hi == null) {
        rngEl.hidden = true;
      } else {
        rngEl.hidden = false;
        const pctPos = lo != null && hi != null && x8 != null ? Math.max(0, Math.min(100, ((x8 - lo) / (hi - lo || 1)) * 100)) : 50;
        rngEl.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center">
          <span class="mu">2-Yr Stretch Range: <b style="color:#e6e8ec">${xa(lo)} to ${xa(hi)}</b></span>
          <span>Now: <b class="ema-c">${xa(x8)}</b> · 2-Yr Pctl: <b class="${r?.ext ? 'warn' : ''}">${pctlText({ pc: r?.pc ?? m?.pc, x8, lo, hi, ext: r?.ext })}</b></span>
        </div><div class="range-bar"><div class="range-dot" style="left:${pctPos.toFixed(1)}%"></div></div>`;
      }
    }

    // RIGHT DOSSIER (Cap-Aware! Trade Ideas / Off-Watchlist puts Company + Dilution + Social Arb right at the top!)
    const cell = (k, v, cls = '', boxCls = '') => `<div class="prim-cell ${boxCls}"><span class="k">${k}</span><span class="v ${cls}">${v}</span></div>`;
    const parts = [];
    const buildCompanyAndDilution = () => {
      const blocks = [];
      // Company Info Snapshot (auto-populated from live SEC EDGAR + board metadata)
      const coName = r?.name || m?.name || ed?.companyName || ed?.name || null;
      const coSic = ed?.sicDescription || r?.indName || m?.indName || r?.secName || m?.secName || null;
      const hq = ed?.origin?.hq;
      const hqTxt = hq ? `${[hq.city, hq.state || hq.name].filter(Boolean).join(', ')}${hq.code ? ' (' + hq.code + ')' : ''}` : (ed?.origin?.label || (S.edgarPending.has(t) ? 'Checking SEC…' : 'n/a'));
      const filerTxt = ed?.origin ? (ed.origin.isFpi ? 'Foreign (20-F/6-K)' : 'US Domestic (10-K/Q)') : 'n/a';
      if (offWatch || S.tiLookup || (ed && !ed.error)) {
        blocks.push(`<div class="panel ex-card" style="border-left:2px solid #c9b56c">
          <div class="box-hd"><span class="tt">Company Info</span><span class="sr">${offWatch ? 'Live Lookup' : esc(tier)}</span></div>
          <div style="font-size:12.5px;font-weight:700;color:#fff;margin-bottom:5px">${esc(coName || (S.edgarPending.has(t) ? `Looking up ${t} on SEC EDGAR…` : t))}</div>
          <div class="prim-grid tabular">
            ${cell('Industry / SIC', esc(coSic || 'n/a'))}
            ${cell('HQ / Origin', esc(hqTxt))}
            ${cell('Filer Type', esc(filerTxt))}
            ${cell('Market Cap', capf(cap))}
          </div>
        </div>`);
      }

      // SEC EDGAR & Dilution — Quick Glance + Clickable Ask-EDGAR Style Modal (SC, MC & Off-Watchlist)
      if (tier === 'SC' || tier === 'MC' || offWatch) {
        const filings = S.sec?.by?.get(t) || [];
        let quickGrid = '';
        if (ed && !ed.error) {
          const c = ed.cash || {}, o = ed.offering || {};
          const runwayTxt = c.ocfPositive ? 'CF Positive' : (c.runwayMonths != null ? `${c.runwayMonths} mo` : 'n/a');
          const needTxt = `${c.cashNeed || 'UNKNOWN'}${c.goingConcern ? ' · GC' : ''}`;
          const abParts = [o.abilityLevel || 'LOW'];
          if (o.atmActive) abParts.push('ATM');
          if (o.babyShelf) abParts.push('Baby');
          else if (o.latestShelf?.effective) abParts.push('S-3 Eff');
          else if (o.latestShelf) abParts.push(o.latestShelf.form);
          const freqTxt = o.raises24m > 0 ? `${o.raises24m} in 24m (${o.lastRaise ? o.lastRaise.ageDays + 'd' : '—'})` : '0 in 24m';
          const shTxt = o.shares12m?.growthPct12m != null
            ? `${pct(o.shares12m.growthPct12m, 1)}${o.shares12m.likelyReverseSplit ? ' R/S' : ''}`
            : 'n/a';
          quickGrid = `<div class="prim-grid tabular" style="margin-bottom:6px">
            ${cell('Cash Runway / Need', `${runwayTxt} · ${needTxt}`, riskCls(c.cashNeed))}
            ${cell('Offering Ability', abParts.join(' · '), riskCls(o.abilityLevel))}
            ${cell('Offering Freq', freqTxt, riskCls(o.freqLevel))}
            ${cell('12m Share Chg', shTxt, o.shares12m?.growthPct12m > 15 ? 'risk-hi' : '')}
          </div>`;
        } else if (S.edgarPending.has(t)) {
          quickGrid = `<div class="mu2" style="font-size:11.5px;margin-bottom:6px">Pulling live SEC EDGAR cash runway, shelves &amp; filings…</div>`;
        }

        let secHtml = filings.length
          ? filings.slice(0, 2).map((f) => `<a class="sec-link" href="${esc(f.link)}" target="_blank" rel="noopener noreferrer">${esc(f.form)} (${esc(f.filed_date)})</a>`).join(' · ')
          : `<span class="mu2">No new filings in last 7d scan.</span>`;
        if (r?.dil) secHtml += `<div style="margin-top:4px;color:#cfd3d8"><b>Verified DB (${esc(r.dil.date)}):</b> ${esc(r.dil.short)}</div>`;
        if (ed && !ed.error && ed.origin?.flags?.some((f) => f.level === 'high' || f.level === 'warn')) {
          const topF = ed.origin.flags.find((f) => f.level === 'high') || ed.origin.flags[0];
          secHtml += `<div style="margin-top:5px;color:${topF.level === 'high' ? '#df858c' : '#d9c578'}"><b>[${esc(ed.origin.code || 'FLAG')}] Origin Flag:</b> ${esc(topF.label)}</div>`;
        }
        const snippetHtml = ed && !ed.error ? renderOfferingSnippet(ed.offeringSnippet) : '';
        const form4BarHtml = ed && !ed.error ? renderForm4SummaryBar(ed.form4Summary) : '';
        blocks.push(`<div class="panel ex-card clickable-card" data-open-modal="dilution" style="font-size:12px" title="Click to open full Ask-EDGAR style Dilution & Board profile">
          <div class="box-hd"><span class="tt">SEC EDGAR &amp; Dilution</span><button type="button" class="edgar-card-btn" data-open-modal="dilution">Full Profile ↗</button></div>
          ${quickGrid}
          <div class="subcard" style="line-height:1.4">${secHtml}</div>
          ${snippetHtml}
          ${form4BarHtml}
        </div>`);
      }

      // Live Social Arb & Outside-the-Box Crowd Radar (StockTwits + Reddit + Promo Flags + 1-Click Arb Links)
      const qSym = encodeURIComponent(t);
      const arbLinks = `<div class="arb-links">
        <a class="arb-lnk" href="https://x.com/search?q=%24${qSym}&f=live" target="_blank" rel="noopener noreferrer">X $${esc(t)} Live ↗</a>
        <a class="arb-lnk" href="https://stocktwits.com/symbol/${qSym}" target="_blank" rel="noopener noreferrer">StockTwits ↗</a>
        <a class="arb-lnk" href="https://www.reddit.com/search/?q=%24${qSym}+OR+${qSym}+stock&sort=new&t=week" target="_blank" rel="noopener noreferrer">Reddit 7d ↗</a>
        <a class="arb-lnk" href="https://trends.google.com/trends/explore?date=now%207-d&geo=US&q=${qSym}%20stock" target="_blank" rel="noopener noreferrer">Google Trends ↗</a>
        <a class="arb-lnk" href="http://openinsider.com/search?q=${qSym}" target="_blank" rel="noopener noreferrer">OpenInsider ↗</a>
        <a class="arb-lnk" href="https://www.sec.gov/edgar/search/#/q=${qSym}" target="_blank" rel="noopener noreferrer">SEC Full-Text ↗</a>
      </div>`;
      let socBody = `<div class="mu2" style="font-size:11.5px">Pulling live StockTwits velocity, Bull/Bear %, Reddit mentions &amp; promo flags…</div>`;
      if (soc && !soc.error) {
        const st = soc.stocktwits || {}, rd = soc.reddit;
        const h52s = fin(r?.h52 ?? m?.h52 ?? dm?.h52);
        const off52s = price != null && h52s > 0 ? ((price / h52s) - 1) * 100 : null;
        const beaten = off52s != null && off52s <= -22;
        const sentP = st.bullPct != null ? (st.bullPct - 50) * 0.65 : 0;
        const xP = x8 != null ? Math.max(-22, Math.min(22, x8 * 9)) : 0;
        const velB = st.msgsPerHour != null && st.msgsPerHour >= 25 ? (sentP >= 0 ? 6 : -6) : 0;
        let scScore = Math.max(0, Math.min(100, Math.round(50 + sentP + xP + velB)));
        if (beaten && scScore > 64) scScore = 64;
        const scLbl = beaten && scScore >= 55 ? 'RELIEF BOUNCE' : scScore >= 78 ? 'EXTREME EUPHORIA' : scScore >= 62 ? 'HOT / CROWDED' : scScore <= 22 ? 'EXTREME PANIC' : scScore <= 38 ? 'CAPITULATION' : 'NEUTRAL';
        const scCls = beaten && scScore >= 55 ? 'warn' : scScore >= 62 ? 'pos' : scScore <= 38 ? 'neg' : 'mu';
        const flags = (soc.flags || []).slice(0, 2).map((fl) => `<div style="margin-top:4px;font-size:11px;color:${fl.level === 'high' ? '#df858c' : '#d9c578'}"><b>${fl.level === 'high' ? '⚠ HIGH' : '⚠ WATCH'}:</b> ${esc(fl.label)}</div>`).join('');
        const rdLine = rd ? `<div style="margin-top:4px;font-size:11px;color:#cfd3d8"><b>Reddit 24h:</b> #${rd.rank} · ${rd.mentions} mentions (${rd.surgePct != null ? (rd.surgePct >= 999 ? 'NEW' : pct(rd.surgePct, 0)) : '—'})</div>` : '';
        const themeLine = st.trendingSummary ? `<div style="margin-top:4px;font-size:11px;color:#cfd3d8;line-height:1.35">${esc(st.trendingSummary)}</div>` : '';
        const gNews = (soc.news || []).slice(0, 2).map((n) => `<div style="margin-top:3px;font-size:11px"><a class="sec-link" href="${esc(n.url || '#')}" target="_blank" rel="noopener noreferrer" style="color:#cfd5de">${esc(n.title)}</a></div>`).join('');
        socBody = `<div style="display:flex;justify-content:space-between;align-items:baseline;font-size:11.5px">
            <span class="mu2">Crowd Meter</span><b class="${scCls} tabular">${scScore}/100 · ${scLbl}</b>
          </div>
          <div class="arb-track"><div class="arb-needle" style="left:${scScore}%"></div></div>
          <div class="prim-grid tabular" style="margin-top:6px">
            ${cell('ST Bull / Bear', st.bullPct != null ? `${st.bullPct}% / ${st.bearPct ?? (100 - st.bullPct)}%` : 'No tags', st.bullPct >= 75 ? 'pos' : st.bullPct != null && st.bullPct <= 30 ? 'neg' : '')}
            ${cell('Velocity / Watch', `${st.msgsPerHour != null ? st.msgsPerHour + '/hr' : 'n/a'} · ${st.watchers != null ? shf(st.watchers) : '—'}`)}
          </div>
          ${st.tagged ? `<div class="arb-bar"><div class="arb-b" style="width:${st.bullPct}%"></div><div class="arb-r" style="width:${100 - st.bullPct}%"></div></div>` : ''}
          ${rdLine}${flags}${themeLine}${gNews}`;
      } else if (soc && soc.error) {
        socBody = `<div class="mu2" style="font-size:11.5px">${esc(soc.error)} — use 1-click checks below:</div>`;
      }
      blocks.push(`<div class="panel ex-card" style="border-left:2px solid #a23bc4">
        <div class="box-hd"><span class="tt">Social Arb &amp; Crowd Radar</span><span class="sr">Live $0/mo</span></div>
        ${socBody}
        ${arbLinks}
      </div>`);
      return blocks;
    };

    const prioritizeProfile = offWatch || S.tiLookup || tier === 'SC';
    if (prioritizeProfile) parts.push(...buildCompanyAndDilution());

    // 1. Primitives Card (with Gold 8 EMA + Purple Bollinger Band expansion)
    parts.push(`<div class="panel ex-card">
      <div class="box-hd"><span class="tt">Primitives</span><span class="sr">${esc(r?.secName || m?.secName || tier)}</span></div>
      <div class="prim-grid tabular">
        ${cell('8EMA × ATR', xa(x8), 'ema-c', 'ema-box')}
        ${cell('vs 8 EMA', pct(e8p, 1), 'ema-c', 'ema-box')}
        ${cell('BB State', esc(bbState), 'bb-c', 'bb-box')}
        ${cell('BB Outside / z20', `${bbOut != null ? pct(bbOut, 1) : '—'} · ${zf(z20)}`, 'bb-c', 'bb-box')}
        ${cell('BB Bands (20,2)', bbu != null && bbl != null ? `${px(bbl)}–${px(bbu)}` : 'n/a', 'bb-c', 'bb-box')}
        ${cell('BB Width', bbWidthPct != null ? bbWidthPct.toFixed(1) + '%' : 'n/a', 'bb-c', 'bb-box')}
        ${cell('Daily RSI 14', rsiVal != null ? rsiVal.toFixed(1) + ' pts' : 'n/a')}
        ${cell('Streak', esc(stkLbl), stkSide === 'down' ? 'stk-dn' : stkSide === 'up' ? 'stk-up' : '')}
        ${cell('RVOL', rvolVal != null ? rvolVal.toFixed(2) + '×' : 'n/a')}
        ${cell('Est Sh/d', shf(avgSh), thin ? 'neg' : '')}
      </div>
    </div>`);

    // 2. Multi-Day Extension Ladder (Block #1 — ALL caps)
    parts.push(`<div class="panel ex-card">
      <div class="box-hd"><span class="tt">Multi-Day Extension</span><span class="sr">Cap ${capf(cap)}</span></div>
      <div class="lad-grid tabular">
        ${cell('1-Day', pct(d1, 1), ud(d1))}
        ${cell('3-Day', pct(d3, 1), ud(d3))}
        ${cell('5-Day', pct(d5, 1), ud(d5))}
        ${cell('vs VWAP 20', pct(r?.vwp ?? m?.vwp, 1), ud(r?.vwp ?? m?.vwp))}
      </div>
    </div>`);

    // 2b. Sector & Group Strength (MC & LC primary focus — ZERO valuation multiples)
    if (tier === 'MC' || tier === 'LC') {
      const sec = sectorIntelFor(t, r?.secName || m?.secName || ed?.sicDescription, r?.indName || m?.indName, d5);
      const secTitle = sec.etf ? `${sec.etf.name} (${sec.etf.t})` : (sec.secName || 'Sector n/a');
      const rankBadge = sec.rank != null ? `#${sec.rank} / ${sec.totalSectors} (5d)` : tier;
      const rsLabel = sec.secVsSpy5 != null ? `${pct(sec.secVsSpy5, 1)} vs SPY` : 'n/a';
      const stkVsSec = sec.stockVsSec5 != null ? `${pct(sec.stockVsSec5, 1)} vs ${sec.etf?.t || 'Sec'}` : 'n/a';
      let indLine = '';
      if (sec.bgGroup) {
        indLine = `<div class="subcard" style="margin-top:6px;font-size:11.5px;display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span><b style="color:#e6e8ec">${esc(sec.bgGroup.group)}</b> <span class="mu2">(#${sec.bgGroup.rank_d5}/25)</span></span>
          <span class="tabular ${ud(sec.bgGroup.d5_med)}">${pct(sec.bgGroup.d5_med, 1)} 5d · ${Math.round(sec.bgGroup.above8_pct)}% &gt;8E</span>
        </div>`;
      } else if (sec.indName) {
        indLine = `<div class="subcard" style="margin-top:6px;font-size:11.5px;display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span style="color:#cfd3d8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(sec.indName)}">${esc(sec.indName)}</span>
          <span class="tabular mu2">${sec.indStats ? `${sec.indStats.above8}/${sec.indStats.n} &gt;8E · ${pct(sec.indStats.med5, 1)} 5d` : 'Industry'}</span>
        </div>`;
      }
      parts.push(`<div class="panel ex-card">
        <div class="box-hd"><span class="tt">Sector &amp; Group Strength</span><span class="sr">${esc(rankBadge)}</span></div>
        <div style="font-size:12px;font-weight:600;color:#fff;margin-bottom:6px">${esc(secTitle)}</div>
        <div class="prim-grid tabular">
          ${cell('Sector 1d / 5d', sec.etf ? `${pct(sec.etf.d1, 1)} / ${pct(sec.etf.d5, 1)}` : 'n/a', ud(sec.etf?.d5))}
          ${cell('Sector 5d vs SPY', rsLabel, ud(sec.secVsSpy5))}
          ${cell('Stock 5d vs Sector', stkVsSec, ud(sec.stockVsSec5))}
          ${cell('Sector 8EMA × ATR', sec.etf?.x != null ? xa(sec.etf.x) : 'n/a', 'ema-c', 'ema-box')}
        </div>
        ${indLine}
      </div>`);
    }

    // 3. 52-Week, Short Interest & Days to Cover (ALL caps)
    const h52 = fin(r?.h52 ?? m?.h52 ?? dm?.h52), l52 = fin(r?.l52 ?? m?.l52 ?? dm?.l52);
    const offHi = price != null && h52 > 0 ? ((price / h52) - 1) * 100 : null;
    const offLo = price != null && l52 > 0 ? ((price / l52) - 1) * 100 : null;
    const si = S.shortInt?.get(t) || null;
    const siPct = fin(si?.short_pct_of_float);
    const dtc = fin(si?.days_to_cover);
    const siCls = siPct != null ? (siPct >= 20 ? 'ema-c' : siPct >= 10 ? 'warn' : '') : '';
    let rsExSub = '';
    if (rsEx.badges.length) {
      const bits = [];
      if (rsEx.regsho) bits.push(`<span class="tag regsho" title="${esc(rsEx.badges.find((b) => b.kind === 'REG_SHO')?.title || '')}">REG SHO</span> <span class="mu">${esc(rsEx.regsho.ex || 'Threshold')}</span>`);
      if (rsEx.exempt) {
        const ex = rsEx.exempt;
        const exTitle = rsEx.badges.find((b) => b.kind === 'EXEMPT_SPIKE')?.title || '';
        bits.push(`<span class="tag exempt" title="${esc(exTitle)}">EXEMPT SPIKE</span> <b style="color:#e6e8ec">${ex.pct != null ? ex.pct.toFixed(1) + '%' : '—'}</b> <span class="mu2">(${shf(ex.vol)} sh${ex.ratio != null ? ` · ${ex.ratio.toFixed(1)}× 20d` : ''})</span>`);
      }
      rsExSub = `<div class="subcard tabular" style="margin-top:6px;font-size:11px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:5px;line-height:1.45">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px">${bits.join('')}</div>
        <span class="mu2" style="font-size:10.5px">T+1 ${esc(rsEx.t1Short || 'n/a')}</span>
      </div>`;
    }
    parts.push(`<div class="panel ex-card">
      <div class="box-hd"><span class="tt">52-Week Range &amp; Short Interest</span><span class="sr">${si?.settlement_date ? 'SI ' + esc(si.settlement_date) : 'Own range'}</span></div>
      <div class="prim-grid tabular">
        ${cell('52-Wk High', h52 != null ? `${px(h52)} (${pct(offHi, 1)})` : (S.sqPending.has(t) ? 'Loading…' : 'n/a'))}
        ${cell('52-Wk Low', l52 != null ? `${px(l52)} (${pct(offLo, 1)})` : (S.sqPending.has(t) ? 'Loading…' : 'n/a'))}
        ${cell('Short % Float', siPct != null ? `${siPct.toFixed(1)}%` : 'n/a', siCls)}
        ${cell('Days to Cover', dtc != null ? `${dtc.toFixed(1)}d` : 'n/a', dtc != null && dtc >= 5 ? 'warn' : '')}
      </div>
      ${rsExSub}
    </div>`);

    // Live Nasdaq Halt Alert (ALL caps — only shown if halted in current halts.json feed)
    const allHalts = S.halts?.by?.get(t) || [];
    if (allHalts.length) {
      const h0 = allHalts[0];
      parts.push(`<div class="panel ex-card" style="border-left:2px solid #c46b72">
        <div class="box-hd"><span class="tt neg">⚠ Live Nasdaq Trading Halt (${allHalts.length})</span><span class="sr">${esc(h0.reason_code || 'LULD')}</span></div>
        <div class="subcard tabular" style="font-size:11.5px;line-height:1.45">
          <div><b>Halted:</b> ${esc(h0.halt_mt || h0.halt_et || 'Today')} · <b>Status:</b> <span class="${h0.open ? 'neg' : 'pos'}">${h0.open ? 'HALTED (OPEN)' : 'Resumed ' + esc(h0.resume_trade_mt || '')}</span></div>
        </div>
      </div>`);
    }

    // 4. Earnings & Options Implied Move + Compact Dealer Gamma Strip (Block #2 — MC & LC ONLY)
    if (tier === 'MC' || tier === 'LC') {
      const ne = nextEarnings(t, S.cons);
      const sp = ((S.spreads || {}).earnings || []).find((e) => String(e.ticker || '').toUpperCase() === t);
      const erDt = r?.erDate ? fmtDay(r.erDate) : (ne ? `${fmtDay(ne.date)} · ${ne.when}` : 'None scheduled');
      parts.push(`<div class="panel ex-card">
        <div class="box-hd"><span class="tt">Earnings &amp; Implied Move</span><span class="sr">${tier} only</span></div>
        <div class="prim-grid tabular">
          ${cell('Next ER', esc(erDt))}
          ${cell('Implied / Past', `${sp?.implied_move_pct != null ? '±' + sp.implied_move_pct.toFixed(1) + '%' : '—'} / ${sp?.mean_abs_pct != null ? '±' + sp.mean_abs_pct.toFixed(1) + '%' : '—'}`)}
        </div>
      </div>`);
      ensureGamma();
      const gammaStripHtml = renderDealerGammaStrip(t, tier, S.gamma);
      if (gammaStripHtml) parts.push(gammaStripHtml);
    }

    // 5. Halt & Volatility Context + Last 5 Squeezes (clickable dates jump chart right to that squeeze — SC ONLY)
    if (tier === 'SC') {
      const sq = dm;
      let sqBody = `<div class="mu2" style="font-size:11.5px">Calculating from daily bar history…</div>`;
      if (sq) {
        if (sq.squeezes.length) {
          sqBody = `<div class="sq-grid tabular">
            ${cell('Avg Run', pct(sq.avgRun, 0), 'pos')}
            ${cell('Avg Fade', pct(sq.avgFade, 0), 'neg')}
            ${cell('Avg Time', sq.avgDays.toFixed(1) + 'd')}
          </div>` + sq.squeezes.map((s) => `<button type="button" class="sq-row tabular ${S.sqActiveDate === s.date ? 'sq-active' : ''}" data-sq-date="${esc(s.date)}" title="Click to jump chart to ${esc(s.date)}"><span>${esc(s.date)} <span class="mu2">↗</span></span><span class="pos">${pct(s.runPct, 0)}</span><span class="neg">${pct(s.fadePct, 0)}</span><span>${s.days}d</span></button>`).join('');
        } else {
          sqBody = `<div class="mu2" style="font-size:11.5px">No completed ≥40% squeezes in bar history (${sq.barsCount || 0}d).</div>`;
        }
      }
      parts.push(`<div class="panel ex-card">
        <div class="box-hd"><span class="tt">Last 5 Squeezes</span><span class="sr">Click date to jump · SC only</span></div>
        ${sqBody}
      </div>`);

      const hRows = S.halts?.by?.get(t) || [];
      const atrPct = atr != null && price > 0 ? (atr / price) * 100 : null;
      const dvolM = r?.dvol != null ? '$' + (r.dvol / 1e6).toFixed(1) + 'M/d' : (m?.dv != null ? '$' + (m.dv / 1000).toFixed(1) + 'M/d' : 'n/a');
      parts.push(`<div class="panel ex-card">
        <div class="box-hd"><span class="tt">Halt &amp; Volatility Context</span><span class="sr">SC only</span></div>
        <div class="prim-grid tabular">
          ${cell('LULD Halts', hRows.length ? `${hRows.length} (${esc(hRows[0].reason_code || 'LULD')})` : '0 today', hRows.length ? 'warn' : '')}
          ${cell('ATR / Price', atr != null ? `${px(atr)} (${atrPct != null ? atrPct.toFixed(1) + '%' : '—'})` : 'n/a')}
          ${cell('20d Dollar Vol', dvolM)}
          ${cell('Float / Cap', capf(cap))}
        </div>
      </div>`);
    }

    // 6. SEC EDGAR & Dilution + Social Arb (when not already promoted to top for SC / TI Lookup)
    if (!prioritizeProfile) parts.push(...buildCompanyAndDilution());

    // 7. Recent News Headlines (ALL caps, lazy-loaded per letter shard from ./data/headlines/<shard>.json)
    const hlItems = ensureHeadlines(t);
    if (hlItems === null) {
      parts.push(`<div class="panel ex-card"><div class="box-hd"><span class="tt">Recent News Headlines</span><span class="sr">Loading…</span></div><div class="mu2" style="font-size:11.5px">Fetching recent headlines for ${esc(t)}…</div></div>`);
    } else if (hlItems.length) {
      const fmtMt = (iso) => {
        const ms = Date.parse(iso || '');
        if (!Number.isFinite(ms)) return '';
        return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms)) + ' MT';
      };
      parts.push(`<div class="panel ex-card">
        <div class="box-hd"><span class="tt">Recent News Headlines</span><span class="sr">${hlItems.length} recent</span></div>
        <div style="display:flex;flex-direction:column;gap:5px">
          ${hlItems.slice(0, 4).map((it) => `<div class="subcard" style="padding:5px 7px;font-size:11.5px;line-height:1.35">
            <a class="sec-link" href="${esc(it.url || '#')}" target="_blank" rel="noopener noreferrer" style="display:block;color:#d8dce2">${esc(it.title)}</a>
            <div class="mu2" style="font-size:10.5px;margin-top:2px">${esc(it.publisher || '')}${it.published_utc ? ' · ' + esc(fmtMt(it.published_utc)) : ''}</div>
          </div>`).join('')}
        </div>
      </div>`);
    }

    // 8. Today's DAS Fills (Block #5 — ALL caps, ONLY shown if Austin traded it today!)
    const dasRow = (S.das?.tickers || []).find((x) => String(x.ticker || '').toUpperCase() === t);
    if (dasRow) {
      parts.push(`<div class="panel ex-card" style="border-left:2px solid #5ea87e">
        <div class="box-hd"><span class="tt">Your DAS Fills Today</span><span class="sr">Live log</span></div>
        <div class="prim-grid tabular">
          ${cell('Fills', `${fin(dasRow.fills) ?? 0} fills`)}
          ${cell('Net Shares', `${fin(dasRow.net_shares) == null ? 'n/a' : sg(dasRow.net_shares) + Math.abs(dasRow.net_shares) + ' sh'}`)}
        </div>
      </div>`);
    }

    // 8. My Radar Note (ONLY shown if this specific ticker is on RADAR.md!)
    const radMatch = (S.enrich?.radar || []).find((x) => String(x.ticker || '').toUpperCase() === t);
    if (radMatch) {
      parts.push(`<div class="panel ex-card" style="border-left:2px solid #c9b56c;font-size:12px">
        <div class="box-hd"><span class="tt warn">On Your Radar</span><span class="tag">${esc(radMatch.status)}</span></div>
        <div class="subcard" style="color:#e6e8ec;line-height:1.4">${esc(radMatch.note)}</div>
      </div>`);
    }

    // 9. Latest Headline & 24h News
    const liveNews = freshNews(S.news, [t], Date.now(), 4);
    let newsHtml = '';
    if (r?.headline) {
      const hObj = typeof r.headline === 'object' ? r.headline : { title: String(r.headline) };
      const hTitle = hObj.title || hObj.headline || hObj.text || '';
      const hUrl = hObj.url && /^https?:\/\//i.test(String(hObj.url)) ? hObj.url : null;
      if (hTitle) newsHtml += `<div style="margin-bottom:5px;color:#e6e8ec">${hUrl ? `<a class="sec-link" href="${esc(hUrl)}" target="_blank" rel="noopener noreferrer">${esc(hTitle)}</a>` : esc(hTitle)}</div>`;
    }
    if (liveNews.length) {
      newsHtml += liveNews.map((n) => `<div style="padding:3px 0;border-top:1px solid #1f242c">${n.url ? `<a class="sec-link" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>` : esc(n.title)} <span class="mu2">${esc(mtClock(n.at))}</span></div>`).join('');
    }
    if (!newsHtml) newsHtml = '<span class="mu2">No headline in scan or last 24h feed.</span>';
    parts.push(`<div class="panel ex-card" style="font-size:12px">
      <div class="box-hd"><span class="tt">Catalyst &amp; Headlines</span><span class="sr">24h</span></div>
      <div class="subcard" style="line-height:1.4">${newsHtml}</div>
    </div>`);

    const dEl = $('exDossier');
    if (dEl) dEl.innerHTML = parts.join('');
    if (S.modalOpen) paintModal();
  }

  function paintModal() {
    const bg = $('exModalBg'), body = $('exModalBody'), title = $('exModalTitle'), sub = $('exModalSub');
    if (!bg || !body) return;
    bg.hidden = !S.modalOpen;
    if (!S.modalOpen || !S.sel) return;
    const t = S.sel;
    const r = S.rows.find((x) => x.t === t) || S.mlUniverse.find((x) => x.t === t);
    const ed = S.edgarCache.get(t);
    const cell = (k, v, cls = '') => `<div class="prim-cell"><span class="k">${k}</span><span class="v ${cls}">${v}</span></div>`;
    document.querySelectorAll('#exModalBg [data-mtab]').forEach((b) => b.classList.toggle('on', b.dataset.mtab === S.modalTab));
    if (title) title.textContent = `${t} · ${ed?.name || r?.name || ''}`;
    if (sub) {
      sub.innerHTML = ed && !ed.error
        ? `CIK ${ed.cik} · ${esc(ed.sicDescription || '')} · <a class="sec-link" href="${esc(ed.secUrl)}" target="_blank" rel="noopener noreferrer">Open on SEC.gov ↗</a>`
        : 'SEC EDGAR Live Dossier';
    }
    if (!ed) {
      body.innerHTML = `<div class="mu2" style="padding:20px">Loading live SEC EDGAR filings, XBRL cash runway, and officers/directors for ${esc(t)}…</div>`;
      return;
    }
    if (ed.error) {
      body.innerHTML = `<div class="ex-flag-item warn">${esc(ed.error)}</div>`;
      return;
    }

    if (S.modalTab === 'origin') {
      const o = ed.origin || {};
      const hq = o.hq || {}, inc = o.incorporation || {};
      const flagsHtml = (o.flags || []).length
        ? o.flags.map((f) => `<div class="ex-flag-item ${esc(f.level)}"><b>${f.level === 'high' ? '⚠ HIGH FLAG' : f.level === 'warn' ? '⚠ WATCH' : 'ℹ NOTE'}:</b> ${esc(f.label)}</div>`).join('')
        : `<div class="subcard pos" style="font-size:12px">No suspicious jurisdiction, phone, VIE/PRC, or shell flags detected in SEC record.</div>`;
      const insiders = o.insiders || [];
      const insTable = insiders.length
        ? `<table class="ex-mtable"><thead><tr><th>Name</th><th>Title</th><th>Role</th><th>Location</th><th>Last Filing</th></tr></thead><tbody>` +
          insiders.map((p) => `<tr><td><b style="color:#fff">${esc(p.name)}</b></td><td>${esc(p.title)}</td><td><span class="tag">${esc(p.role)}</span></td><td class="${p.isForeignLoc && hq.isUS ? 'risk-hi' : 'mu'}">${esc(p.location || '—')}</td><td class="mu2 tabular">${esc(p.lastFiled || p.source || '—')}</td></tr>`).join('') +
          `</tbody></table>`
        : `<div class="subcard mu2">No Form 3/4/5 XML filings found${o.isFpi ? ' (Foreign Private Issuers are exempt from US Form 4 insider filings — inspect 20-F Item 6 on SEC.gov)' : ''}.</div>`;
      const formerHtml = (o.formerNames || []).length
        ? `<div class="subcard" style="font-size:12px">${o.formerNames.map((fn) => `<div style="padding:2px 0"><b style="color:#e6e8ec">${esc(fn.name)}</b> <span class="mu2">(${esc(String(fn.from || '').slice(0, 10))} → ${esc(String(fn.to || '').slice(0, 10))})</span></div>`).join('')}</div>`
        : `<div class="subcard mu2">No prior corporate names on record.</div>`;

      const form4BarHtml = renderForm4SummaryBar(ed.form4Summary);
      const form4FilingsHtml = renderForm4Filings(ed.form4Summary);
      const form4Section = form4BarHtml
        ? `<div><div class="box-hd"><span class="tt">Form 4 Open-Market Activity</span><span class="sr">Code P / S only</span></div>${form4BarHtml}${form4FilingsHtml ? `<div style="margin-top:6px">${form4FilingsHtml}</div>` : ''}</div>`
        : '';

      body.innerHTML = `
        <div class="ex-mgrid2">
          <div class="ex-mtile"><span class="k">Listed Headquarters (SEC Business Address)</span><div class="v">${esc(hq.flag || '🌐')} ${esc(hq.name || 'Unknown')}</div><span class="s">${esc([hq.street, hq.city, hq.state, hq.zip].filter(Boolean).join(', ') || 'No address on file')}${hq.phone ? ' · Phone: ' + esc(hq.phone) : ''}</span></div>
          <div class="ex-mtile"><span class="k">Jurisdiction of Incorporation</span><div class="v">${esc(inc.flag || '🌐')} ${esc(inc.name || 'Unknown')}</div><span class="s">${o.isFpi ? 'Foreign Private Issuer (20-F / 6-K)' : 'US Domestic Filer (10-K / 10-Q)'}${o.prcHkVieDisclosure ? ' · PRC/HK/VIE Ops Disclosed' : ''}</span></div>
        </div>
        <div><div class="box-hd"><span class="tt">Suspicious / Hidden-Origin Checks</span><span class="sr">Objective SEC facts</span></div>${flagsHtml}</div>
        ${form4Section}
        <div><div class="box-hd"><span class="tt">Officers &amp; Board of Directors (${insiders.length})</span><span class="sr">SEC Form 3/4/5 &amp; Filings</span></div>${insTable}</div>
        <div><div class="box-hd"><span class="tt">Former Corporate Names</span><span class="sr">Shell / Rebrand history</span></div>${formerHtml}</div>`;
      return;
    }

    const c = ed.cash || {}, o = ed.offering || {};
    const runwayVal = c.ocfPositive ? 'CF Positive' : (c.runwayMonths != null ? `${c.runwayMonths} mo` : 'n/a');
    const shelfDesc = o.latestShelf
      ? `${o.latestShelf.form} (${o.latestShelf.date})${o.latestShelf.effective ? ' · EFFECTIVE' : ' · PENDING'}${o.latestShelf.capacityUsd ? ' · ' + usdShort(o.latestShelf.capacityUsd) : ''}`
      : 'No active S-3 / F-3 shelf in last 3 yrs';
    const filingsHtml = (o.filings || []).length
      ? `<table class="ex-mtable tabular"><thead><tr><th>Date</th><th>Age</th><th>Form</th><th>Category</th><th>Link</th></tr></thead><tbody>` +
        o.filings.map((f) => `<tr><td>${esc(f.date)}</td><td class="mu2">${f.ageDays}d ago</td><td><b style="color:#fff">${esc(f.form)}</b></td><td><span class="tag ${f.cat === '424B5' || f.cat === 'S-1' ? 'sec' : ''}">${esc(f.cat)}</span></td><td>${f.url ? `<a class="sec-link" href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">SEC Filing ↗</a>` : '—'}</td></tr>`).join('') +
        `</tbody></table>`
      : `<div class="subcard mu2">No 424B, S-3/F-3, S-1/F-1, Form D, or 8-K Item 3.02 filings in the last 24 months.</div>`;

    body.innerHTML = `
      <div class="ex-mgrid4 tabular">
        <div class="ex-mtile"><span class="k">Cash Need</span><div class="v ${riskCls(c.cashNeed)}">${esc(c.cashNeed || 'UNKNOWN')}</div><span class="s">Runway: ${esc(runwayVal)}${c.goingConcern ? ' · Going Concern!' : ''}</span></div>
        <div class="ex-mtile"><span class="k">Offering Ability</span><div class="v ${riskCls(o.abilityLevel)}">${esc(o.abilityLevel || 'LOW')}</div><span class="s">${o.atmActive ? 'ATM Active' : 'No ATM detected'}${o.babyShelf ? ' · Baby Shelf' : ''}</span></div>
        <div class="ex-mtile"><span class="k">Offering Frequency</span><div class="v ${riskCls(o.freqLevel)}">${esc(o.freqLevel || 'NONE')}</div><span class="s">${o.raises12m} in 12m · ${o.raises24m} in 24m</span></div>
        <div class="ex-mtile"><span class="k">12m Share Dilution</span><div class="v ${o.shares12m?.growthPct12m > 15 ? 'risk-hi' : ''}">${o.shares12m?.growthPct12m != null ? pct(o.shares12m.growthPct12m, 1) : 'n/a'}</div><span class="s">${o.shares12m?.likelyReverseSplit ? 'Likely reverse split' : (o.shares12m?.latestShares ? shf(o.shares12m.latestShares) + ' sh out' : 'n/a')}</span></div>
      </div>
      <div class="ex-mgrid2 tabular">
        <div class="panel ex-card">
          <div class="box-hd"><span class="tt">Cash &amp; Operating Burn</span><span class="sr">${esc(c.cashForm || 'XBRL')} · ${esc(c.cashDate || 'n/a')}</span></div>
          <div class="prim-grid">
            ${cell('Cash & ST Inv', usdShort(c.totalCashUsd))}
            ${cell('Monthly Burn', c.ocfPositive ? 'CF Positive' : usdShort(c.monthlyBurnUsd), c.ocfPositive ? 'pos' : 'neg')}
            ${cell('Quarterly Burn', c.ocfPositive ? 'CF Positive' : usdShort(c.quarterlyBurnUsd))}
            ${cell('Total Debt', usdShort(c.debtUsd))}
          </div>
        </div>
        <div class="panel ex-card">
          <div class="box-hd"><span class="tt">Open Shelves, ATM &amp; Baby Shelf</span><span class="sr">SEC Rule I.B.6</span></div>
          <div class="subcard" style="line-height:1.5;font-size:12px">
            <div><b>Shelf:</b> ${esc(shelfDesc)}</div>
            <div><b>ATM Program:</b> ${o.atmActive ? `<span class="risk-hi">YES${o.atmCapacityUsd ? ' (' + usdShort(o.atmCapacityUsd) + ')' : ''}</span>` : 'None detected on latest cover pages'}${o.elocActive ? ' · <span class="risk-hi">ELOC Detected</span>' : ''}</div>
            <div><b>Baby Shelf (&lt;$75M float):</b> ${o.babyShelf ? `<span class="warn">YES · 1/3 Annual Cap ≈ ${usdShort(o.babyShelfCapUsd)}</span>` : 'No (or float ≥$75M / S-3ASR)'}</div>
            ${r?.dil ? `<div style="margin-top:5px;padding-top:5px;border-top:1px solid #242a34"><b>Verified Dilution DB (${esc(r.dil.date)}):</b> ${esc(r.dil.short)}</div>` : ''}
          </div>
        </div>
      </div>
      ${renderOfferingSnippet(ed.offeringSnippet)}
      ${renderForm4SummaryBar(ed.form4Summary)}
      <div>
        <div class="box-hd"><span class="tt">24-Month Dilution Filing Timeline (${(o.filings || []).length})</span><span class="sr">424B · S-3/F-3 · S-1/F-1 · EFFECT · 8-K 3.02</span></div>
        ${filingsHtml}
      </div>`;
  }

  async function paintChart(force) {
    const host = $('tdChart'); if (!host || !S.sel || !panelShown($('view-today'))) return;
    const tf = chartTf(); paintTf();
    if (!force && S.chartFor === S.sel && S.chartTfDrawn === tf && Date.now() - S.chartAt < 90000) { redraw(host); return; }
    if (typeof window.radarFetchBars !== 'function') { host.innerHTML = '<div class="empty-state">Chart source not ready.</div>'; return; }
    const t = S.sel;
    if (S.chartFor !== t || S.chartTfDrawn !== tf) host.innerHTML = '<div class="loading-card">Loading chart…</div>';
    try {
      const bars = normalizeBars(await window.radarFetchBars(t, tf));
      if (t !== S.sel || tf !== chartTf()) return;
      S.chartFor = t; S.chartAt = Date.now(); S.chartTfDrawn = tf;
      attachChart(host, bars, { tf, ticker: t, key: t, fills: [], note: '' });
      if (S.pendingFocusDate && tf === 'D') {
        focusDate(host, S.pendingFocusDate.date, 45, S.pendingFocusDate.hl);
        S.pendingFocusDate = null;
      }
    } catch (e) { if (t === S.sel && tf === chartTf()) host.innerHTML = `<div class="chart-error">${esc(e?.message || 'Chart unavailable.')}</div>`; }
  }

  const TFS = ['2m', '10m', '1h', 'D'];
  function chartTf() { const v = typeof window.radarChartTf === 'function' ? window.radarChartTf() : '2m'; return TFS.includes(v) ? v : '2m'; }
  function paintTf() { const tf = chartTf(); document.querySelectorAll('#view-today [data-td-tf]').forEach((b) => { const on = b.dataset.tdTf === tf; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }

  function select(t, { chart = true } = {}) {
    t = String(t || '').trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(t)) return;
    S.sel = t;
    S.sqActiveDate = null;
    window.radarSetSelected?.(t);
    document.querySelectorAll('#exTape [data-t]').forEach((el) => el.classList.toggle('sel-row', el.dataset.t === S.sel));
    paintCenterAndDossier();
    if (chart) paintChart(true);
  }

  function paintAll() {
    syncFromBoard();
    paintRotation();
    paintTape();
    if (!S.sel) { const list = filteredRows(); if (list.length) S.sel = list[0].t; }
    paintCenterAndDossier();
    const c = $('tdChart'); if (c && panelShown($('view-today'))) redraw(c);
  }

  function ensureFeeds() {
    if (S.feedsP || !panelShown($('view-today'))) return S.feedsP;
    S.feedsP = loadFeeds().then(() => { S.loaded = true; paintAll(); paintChart(true); });
    return S.feedsP;
  }

  async function refresh({ force = false } = {}) {
    paintAll();
    if (panelShown($('view-today'))) { ensureFeeds(); paintChart(false); }
  }

  function build(root) {
    if (!document.getElementById('todayTabCss')) { const s = document.createElement('style'); s.id = 'todayTabCss'; s.textContent = CSS; document.head.appendChild(s); }
    root.innerHTML = `<div class="ex-shell">
      <div class="ex-rot-wrap">
        <div class="panel ex-rot tabular">
          <div class="ex-rot-lane" id="exRotRs"></div>
          <div class="ex-rot-div"></div>
          <div class="ex-rot-lane" id="exRotRw"></div>
          <button type="button" class="chip" id="exRotExp">Expand ▾</button>
        </div>
        <div class="ex-rot-drawer" id="exRotDrawer" hidden></div>
      </div>
      <div class="ex-grid3">
        <section class="panel ex-rail">
          <div class="ex-rail-hd">
            <div class="ex-rail-row">
              <button type="button" data-sys="SC" class="chip on">SC</button>
              <button type="button" data-sys="ML" class="chip">ML/LC</button>
              <button type="button" id="exMlScope" class="chip on" hidden title="Toggle Full Mid/Large universe vs Extended Scan only">Full</button>
              <button type="button" id="exFloor" class="chip" title="Require ≥1M est. shares/day">≥1M</button>
              <input id="exSearch" class="ex-in" placeholder="Find…" style="width:68px;margin-left:auto" autocomplete="off" spellcheck="false">
            </div>
            <div class="ex-rail-row">
              <button type="button" data-side="ALL" class="chip on">All</button>
              <button type="button" data-side="UP" class="chip">Up</button>
              <button type="button" data-side="DOWN" class="chip">Down</button>
              <select id="exSort" class="ex-sel" style="margin-left:auto" aria-label="Sort">
                <option value="absX">8EMA × ATR</option>
                <option value="rsi">RSI 14</option>
                <option value="streak">Streak</option>
                <option value="volX">RVOL</option>
              </select>
            </div>
          </div>
          <div class="ex-grp-bar" id="exGrpBar" hidden></div>
          <div class="ex-rail-scroll tabular" id="exTape" data-pane-scroll-off></div>
        </section>

        <section class="panel ex-center">
          <div class="ex-ch-hd">
            <div style="display:flex;align-items:center;gap:8px;min-width:0">
              <b id="exSym" style="font-size:17px;color:#fff">—</b>
              <span id="exTier" class="tag"></span>
              <button type="button" id="exOriginPill" class="orig-pill" hidden></button>
              <span id="exRegShoBadges" style="display:inline-flex;align-items:center;gap:4px" hidden></span>
              <span id="exName" class="mu" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <span id="exRead" class="tabular" style="font-size:12.5px"></span>
              <button type="button" id="exTiSync" class="chip" hidden title="Live Trade Ideas auto-sync (click to pause/resume)">TI Sync</button>
              <input id="tdTick" class="ex-in" maxlength="10" placeholder="TI Link…" title="Trade Ideas External Link target — or type any ticker + Enter for instant Company Info, Dilution & Social Arb" style="width:76px;text-transform:uppercase" autocomplete="off" spellcheck="false">
              <div class="chart-tabs" id="tdTf" role="group" aria-label="Chart timeframe">
                <button type="button" data-td-tf="2m">2M</button>
                <button type="button" data-td-tf="10m">10M</button>
                <button type="button" data-td-tf="1h">1H</button>
                <button type="button" data-td-tf="D">D</button>
              </div>
            </div>
          </div>
          <div class="ex-ch-leg tabular">
            <div id="exLeg" style="display:flex;gap:14px;flex-wrap:wrap"></div>
            <span class="mu2" style="font-size:11px">8 EMA gold · BB purple · 2M / 10M / 1H / D</span>
          </div>
          <div class="td-chart" id="tdChart" data-interactive-chart></div>
          <div class="ex-range tabular" id="exRange"></div>
        </section>

        <aside class="ex-dossier" id="exDossier" data-pane-scroll-off></aside>
      </div>
      <div class="ex-modal-bg" id="exModalBg" hidden>
        <div class="ex-modal" role="dialog" aria-modal="true">
          <div class="ex-modal-hd">
            <div>
              <div id="exModalTitle" style="font-size:15px;font-weight:700;color:#fff"></div>
              <div id="exModalSub" class="mu2" style="font-size:11.5px;margin-top:2px"></div>
            </div>
            <button type="button" class="chip" id="exModalClose">× Close</button>
          </div>
          <div class="ex-modal-tabs">
            <button type="button" class="chip on" data-mtab="dilution">Dilution &amp; Cash Profile</button>
            <button type="button" class="chip" data-mtab="origin">Country of Origin &amp; Board</button>
          </div>
          <div class="ex-modal-body" id="exModalBody"></div>
        </div>
      </div>
    </div>`;

    root.addEventListener('click', (e) => {
      if (e.target.closest('#exModalClose') || e.target === $('exModalBg')) { S.modalOpen = false; paintModal(); return; }
      const mtab = e.target.closest('[data-mtab]');
      if (mtab) { S.modalTab = mtab.dataset.mtab; paintModal(); return; }
      if (e.target.closest('#exOriginPill')) { S.modalTab = 'origin'; S.modalOpen = true; paintModal(); return; }
      if (e.target.closest('a')) return;
      const om = e.target.closest('[data-open-modal]');
      if (om) { S.modalTab = om.dataset.openModal || 'dilution'; S.modalOpen = true; paintModal(); return; }
      if (e.target.closest('#exRotExp')) { S.rotOpen = !S.rotOpen; paintRotation(); return; }
      if (e.target.closest('#exGrpClr')) { S.activeGroupId = null; paintRotation(); paintTape(); const l = filteredRows(); if (l.length) select(l[0].t); return; }
      const gr = e.target.closest('[data-grp]');
      if (gr) {
        const gid = gr.dataset.grp;
        S.activeGroupId = S.activeGroupId === gid ? null : gid;
        S.rotOpen = false;
        paintRotation(); paintTape();
        const l = filteredRows(); if (l.length) select(l[0].t);
        return;
      }
      const sy = e.target.closest('[data-sys]');
      if (sy) { S.activeGroupId = null; S.sys = sy.dataset.sys; try { window.localStorage.setItem(SYS_STORE, S.sys); } catch {} paintRotation(); paintTape(); const l = filteredRows(); if (l.length) select(l[0].t); return; }
      const sd = e.target.closest('[data-side]');
      if (sd) { S.side = sd.dataset.side; paintTape(); return; }
      const sqBtn = e.target.closest('[data-sq-date]');
      if (sqBtn) { jumpToSqueeze(sqBtn.dataset.sqDate); return; }
      const tb = e.target.closest('[data-td-tf]');
      if (tb) { if (typeof window.radarSetChartTf === 'function') window.radarSetChartTf(tb.dataset.tdTf); return; }
      if (e.target.closest('a')) return;
      const tr = e.target.closest('[data-t]');
      if (tr) {
        if (tr.dataset.fromGrp) { S.activeGroupId = tr.dataset.fromGrp; S.rotOpen = false; paintRotation(); paintTape(); }
        select(tr.dataset.t);
      }
    });
    $('exFloor').addEventListener('click', () => { S.floor1M = !S.floor1M; try { window.localStorage.setItem(FLOOR_STORE, S.floor1M ? '1' : '0'); } catch {} paintTape(); });
    $('exMlScope').addEventListener('click', () => { S.mlFull = !S.mlFull; paintTape(); });
    $('exSort').addEventListener('change', (e) => { S.sort = e.target.value; paintTape(); });
    $('exSearch').addEventListener('input', (e) => { S.q = e.target.value.trim(); paintTape(); });
    $('exSearch').addEventListener('keydown', (e) => e.stopPropagation());
    const tiBtn = $('exTiSync');
    if (tiBtn) {
      tiBtn.addEventListener('click', () => {
        S.tiSyncOn = !S.tiSyncOn;
        tiBtn.classList.toggle('on', S.tiSyncOn);
        tiBtn.textContent = S.tiSyncOn ? 'TI Sync ●' : 'TI Sync (Paused)';
      });
    }
    const tdTickEl = $('tdTick');
    tdTickEl.addEventListener('focus', (e) => { try { e.target.select(); } catch {} });
    tdTickEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const clean = String(e.target.value || '').trim().toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
        if (clean) activateWatchlistAndSelect(clean);
        e.target.value = '';
      }
      e.stopPropagation();
    });
    tdTickEl.addEventListener('keyup', (e) => e.stopPropagation());
    document.addEventListener('keydown', (e) => {
      if (!panelShown($('view-today')) || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.key === 'Escape' && S.modalOpen) { S.modalOpen = false; paintModal(); return; }
      if (e.key === 'Escape' && S.rotOpen) { S.rotOpen = false; paintRotation(); return; }
      if (e.key === 'j' || e.key === 'k') {
        const els = [...document.querySelectorAll('#exTape [data-t]')];
        const i = els.findIndex((x) => x.dataset.t === S.sel);
        const nx = els[Math.max(0, Math.min(els.length - 1, i + (e.key === 'j' ? 1 : -1)))];
        if (nx) { select(nx.dataset.t); nx.scrollIntoView({ block: 'nearest' }); }
      }
    });
  }

  function parseUrlTicker() {
    try {
      const sp = new URLSearchParams(window.location.search);
      const raw = sp.get('ticker') || sp.get('sym') || (window.location.hash.match(/ticker=([A-Za-z0-9.\-]+)/)?.[1] || '');
      const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
      return /^[A-Z][A-Z0-9.\-]{0,9}$/.test(clean) ? clean : null;
    } catch { return null; }
  }

  function activateWatchlistAndSelect(sym) {
    const clean = String(sym || '').trim().toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(clean)) return;
    S.tiLookup = true;
    const todayBtn = document.querySelector('.view-tab[data-view="today"]');
    if (todayBtn && !todayBtn.classList.contains('active')) todayBtn.click();
    select(clean, { chart: true });
    const inp = $('tdTick');
    if (inp) {
      inp.placeholder = `TI: ${clean}`;
      inp.classList.add('ti-flash');
      setTimeout(() => inp.classList.remove('ti-flash'), 900);
    }
    const dos = $('exDossier');
    if (dos) dos.scrollTop = 0;
  }

  async function boot() {
    const root = $('todayRoot'); if (!root || S.mounted) return;
    S.mounted = true;

    // Single-tab reuse for Trade Ideas "Send to Web" (?ticker=[SYMBOL])
    const TAB_ID = `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const HB_KEY = 'desk_v3_main_hb';
    const JUMP_KEY = 'desk_v3_jump_ticker';
    const urlSym = parseUrlTicker();
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('desk_v3_ticker') : null;

    if (urlSym) {
      let forwarded = false;
      try {
        const hb = JSON.parse(window.localStorage.getItem(HB_KEY) || 'null');
        if (hb && hb.id !== TAB_ID && Date.now() - hb.ts < 6000) {
          if (bc) bc.postMessage({ type: 'select', ticker: urlSym, from: TAB_ID });
          window.localStorage.setItem(JUMP_KEY, JSON.stringify({ ticker: urlSym, ts: Date.now(), from: TAB_ID }));
          forwarded = true;
        }
      } catch {}
      if (forwarded) {
        try { window.close(); } catch {}
      }
      S.sel = urlSym;
      S.tiLookup = true;
    }

    // Keep heartbeat alive + listen for Trade Ideas ticker pushes from launcher tabs
    const pulseHb = () => { try { window.localStorage.setItem(HB_KEY, JSON.stringify({ id: TAB_ID, ts: Date.now() })); } catch {} };
    pulseHb();
    setInterval(pulseHb, 2000);
    if (bc) {
      bc.onmessage = (ev) => {
        if (ev?.data?.type === 'select' && ev.data.ticker && ev.data.from !== TAB_ID) {
          activateWatchlistAndSelect(ev.data.ticker);
          try { window.focus(); } catch {}
        }
      };
    }
    window.addEventListener('storage', (ev) => {
      if (ev.key !== JUMP_KEY || !ev.newValue) return;
      try {
        const msg = JSON.parse(ev.newValue);
        if (msg?.ticker && msg.from !== TAB_ID && Date.now() - msg.ts < 8000) {
          activateWatchlistAndSelect(msg.ticker);
          try { window.focus(); } catch {}
        }
      } catch {}
    });
    window.radarSelectTicker = activateWatchlistAndSelect;

    build(root); paintAll();
    if (urlSym) activateWatchlistAndSelect(urlSym);

    // Local Trade Ideas Auto-Sync Bridge (127.0.0.1:8789) — zero setup in TI, zero new tabs, silent on phone
    let tiFailCount = 0;
    const pollTiBridge = async () => {
      if (!S.tiSyncOn) return;
      try {
        const r = await fetch('http://127.0.0.1:8789/ti-symbol', { cache: 'no-store' });
        if (!r.ok) throw new Error('offline');
        const j = await r.json();
        tiFailCount = 0;
        const btn = $('exTiSync');
        if (btn) {
          btn.hidden = false;
          btn.classList.toggle('on', S.tiSyncOn && !!j.ti_running);
          btn.textContent = !S.tiSyncOn ? 'TI Sync (Paused)' : (j.ti_running ? 'TI Sync ●' : 'TI Sync (Waiting TI)');
        }
        if (j.symbol && j.seq && j.seq !== S.tiLastSeq) {
          const isFirst = S.tiLastSeq === 0;
          S.tiLastSeq = j.seq;
          // Auto-load on every click in TI (and on initial load unless a ?ticker= URL was explicitly opened)
          if (!isFirst || !urlSym) activateWatchlistAndSelect(j.symbol);
        }
      } catch {
        tiFailCount++;
        if (tiFailCount >= 3) { const btn = $('exTiSync'); if (btn) btn.hidden = true; }
      }
    };
    setInterval(() => { if (tiFailCount < 10 || tiFailCount % 20 === 0) pollTiBridge(); else tiFailCount++; }, 500);
    setTimeout(pollTiBridge, 400);
    document.addEventListener('radar:cycle', () => refresh());
    document.addEventListener('radar:charttf', () => { paintTf(); if (panelShown($('view-today'))) paintChart(true); });
    document.addEventListener('radar:view', (e) => { if (e.detail?.view === 'today') refresh({ force: true }); });
    let rt = null; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const c = $('tdChart'); if (c && panelShown($('view-today'))) redraw(c); }, 120); });
    let started = false;
    const start = async () => { if (started) return; started = true; await ensureFeeds(); };
    const later = () => setTimeout(start, 0);
    if (document.readyState === 'complete') later(); else { document.addEventListener('DOMContentLoaded', later, { once: true }); window.addEventListener('load', later, { once: true }); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
}
