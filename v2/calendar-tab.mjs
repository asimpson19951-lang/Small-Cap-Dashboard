// calendar-tab.mjs: Calendar V3 — Economic Releases (12h MT), Event Odds & Earnings Calendar (Dec 20, 2026)
// Flat muted charcoal skin matching Watchlist V3, Breadth V3, Social V1.1, Smart Money V3 & Gamma V3.
// Reads ./data/econ-calendar.json, ./data/econ-schedule.json, ./data/prediction-markets.json, ./data/earnings-consensus.json, ./data/mrmap.json.
import { attachChart, normalizeBars } from './chart-core.mjs?v=V2.28.0';

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const MINUS = '−';

const fin = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sg = (v, d = 1, u = '%') => { v = fin(v); return v == null ? 'n/a' : `${v > 0.004 ? '+' : v < -0.004 ? MINUS : ''}${Math.abs(v).toFixed(d)}${u}`; };
const ud = (v) => { v = fin(v); return v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? 'pos' : 'neg'; };
const px = (v) => { v = fin(v); return v == null ? 'n/a' : `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`; };
const capFmt = (dollars) => {
  dollars = fin(dollars);
  if (dollars == null || dollars <= 0) return '—';
  if (dollars >= 1e12) return `$${(dollars / 1e12).toFixed(1)}T`;
  if (dollars >= 1e9) return `$${(dollars / 1e9).toFixed(1)}B`;
  return `$${Math.round(dollars / 1e6)}M`;
};
const usdVol = (v) => {
  v = fin(v);
  if (v == null || v <= 0) return '';
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${Math.round(v / 1e3)}K`;
  return `$${Math.round(v)}`;
};
const mtTime = (iso) => {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms)) + ' MT';
};
const mtDateLabel = (ymd) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ''))) return String(ymd || '');
  const d = new Date(`${ymd}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(d);
};
const mtTodayIso = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const o = {};
  for (const p of parts) o[p.type] = p.value;
  return `${o.year}-${o.month}-${o.day}`;
};

const CSS = `
#view-calendar {
  --ema-gold: #c98c32;
  --ema-border: #9e6c24;
  --bb-purple: #711e7f;
  --bb-purple-hi: #9d46ad;
  background: #0b0d10;
  color: #e6e8ec;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  -webkit-font-smoothing: antialiased;
}
#view-calendar #calendarAsOf, #view-calendar #calendarSurface, #view-calendar .sk-secbar { display: none !important; }
#view-calendar * { box-sizing: border-box; }
#view-calendar .tabular { font-variant-numeric: tabular-nums; }
#view-calendar .pos { color: #5ea87e !important; }
#view-calendar .neg { color: #c46b72 !important; }
#view-calendar .warn { color: #c9b56c !important; }
#view-calendar .ema-c { color: var(--ema-gold) !important; }
#view-calendar .bb-c { color: var(--bb-purple-hi) !important; }
#view-calendar .mu { color: #9aa1a9; }
#view-calendar .mu2 { color: #8d949e; }

#view-calendar .cal3-shell { width: 100%; padding: 8px 10px 22px; display: flex; flex-direction: column; gap: 10px; }
#view-calendar .cal3-panel { background: #101318; border: 1px solid #242933; border-radius: 6px; padding: 10px 12px; }
#view-calendar .cal3-sub { background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 10px; }
#view-calendar .cal3-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
#view-calendar .cal3-hd .tt { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #e6e8ec; }
#view-calendar .cal3-hd .sr { font-size: 11px; color: #8d949e; }

#view-calendar .cal3-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 8px 12px; }
#view-calendar .cal3-in {
  background: #15181e; border: 1px solid #2c313a; color: #fff; border-radius: 4px;
  padding: 4px 9px; font-size: 12px; outline: none; width: 185px; text-transform: uppercase;
}
#view-calendar .cal3-in:focus { border-color: var(--ema-gold); }
#view-calendar .cal3-chip {
  all: unset; cursor: pointer; background: #15181e; border: 1px solid #2c313a; color: #cfd3d8;
  border-radius: 4px; padding: 3px 9px; font-size: 11px; font-weight: 500; white-space: nowrap;
}
#view-calendar .cal3-chip:hover { border-color: #4b525e; color: #fff; }
#view-calendar .cal3-chip.on { background: #232830; border-color: var(--ema-gold); color: #fff; font-weight: 600; }

#view-calendar .cal3-tag {
  display: inline-block; font-size: 9.5px; font-weight: 700; padding: 1px 5px; border-radius: 3px;
  border: 1px solid #2e343e; background: #1b1f26; color: #aeb5bf; margin-left: 4px; vertical-align: middle;
}
#view-calendar .cal3-tag.hi { background: rgba(201,140,50,0.16); border-color: rgba(201,140,50,0.5); color: #e2a853; }
#view-calendar .cal3-tag.sc { border-color: rgba(201,140,50,0.45); color: #d89b44; }
#view-calendar .cal3-tag.pm { border-color: rgba(113,30,127,0.55); color: #b566c4; }
#view-calendar .cal3-tag.bmo { border-color: rgba(94,168,126,0.42); color: #6eb88d; }
#view-calendar .cal3-tag.amc { border-color: rgba(196,107,114,0.42); color: #d27c83; }

#view-calendar .cal3-topgrid { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.15fr); gap: 10px; align-items: start; }

#view-calendar .cal3-econ-list { display: flex; flex-direction: column; gap: 5px; max-height: 480px; overflow-y: auto; padding-right: 2px; }
#view-calendar .cal3-econ-row {
  display: grid; grid-template-columns: 96px 74px minmax(0, 1fr) auto; gap: 8px; align-items: center;
  background: #14171c; border: 1px solid #212630; border-radius: 4px; padding: 6px 9px; font-size: 12px;
}
#view-calendar .cal3-econ-row.hi { border-left: 2px solid var(--ema-gold); background: #16191f; }

#view-calendar .cal3-odds-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 7px; max-height: 480px; overflow-y: auto; padding-right: 2px; }
#view-calendar .cal3-odd-card { background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; }
#view-calendar .cal3-odd-row { display: flex; flex-direction: column; gap: 3px; font-size: 11.5px; }
#view-calendar .cal3-bar-trk { height: 5px; background: #1f242e; border-radius: 3px; overflow: hidden; }
#view-calendar .cal3-bar-fill { height: 100%; background: linear-gradient(90deg, #711e7f, #c98c32); border-radius: 3px; }

#view-calendar .cal3-er-days { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; }
#view-calendar .cal3-er-day { background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 9px; display: flex; flex-direction: column; gap: 4px; }
#view-calendar .cal3-er-row {
  display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 7px; align-items: center;
  padding: 5px 6px; border-radius: 4px; border: 1px solid transparent; cursor: pointer; font-size: 11.5px;
}
#view-calendar .cal3-er-row:hover { background: #191e27; border-color: #2c3340; }

#view-calendar a.cal3-lnk { color: #9aa1a9; text-decoration: none; }
#view-calendar a.cal3-lnk:hover { color: #fff; text-decoration: underline; }

/* Chart Modal */
#view-calendar .cal3-modal-bg {
  position: fixed; inset: 0; background: rgba(5, 7, 10, 0.8); z-index: 9998;
  display: flex; align-items: center; justify-content: center; padding: 14px;
}
#view-calendar .cal3-modal-bg[hidden] { display: none !important; }
#view-calendar .cal3-modal {
  width: min(1080px, 96vw); height: min(700px, 90vh); background: #101318;
  border: 1px solid #2d3340; border-radius: 8px; display: flex; flex-direction: column; overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
}
#view-calendar .cal3-mhead {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 9px 14px; border-bottom: 1px solid #232833; background: #13171d;
}
#view-calendar .cal3-mchart { flex: 1; min-height: 0; background: #000; position: relative; }

@media (max-width: 1080px) {
  #view-calendar .cal3-topgrid { grid-template-columns: 1fr; }
  #view-calendar .cal3-econ-row { grid-template-columns: 84px 68px minmax(0, 1fr); }
  #view-calendar .cal3-econ-row > :nth-child(4) { display: none; }
}
`;

if (hasDom) {
  const S = {
    mounted: false,
    loading: false,
    loaded: false,
    econCal: null,
    econSched: null,
    pm: null,
    er: null,
    mrBy: new Map(),
    econFilter: 'NEXT14', // NEXT14 | HIGH | ALL
    oddsFilter: 'MACRO',  // MACRO | MEGA | ALL
    erBook: 'ALL',        // ALL | SC | ML | BMO | AMC
    search: '',
    modalSym: null,
    modalTf: 'D',
  };

  const HIGH_IMPACT_RE = /\b(FOMC|Federal Reserve|CPI|Consumer Price|PCE|Personal Income|GDP|Payrolls|Employment Situation|Unemployment|Jobless Claims|PPI|Producer Price|ISM|Consumer Confidence|Retail Sales)\b/i;

  function mergedEcon() {
    const today = mtTodayIso();
    const seen = new Set();
    const out = [];
    for (const r of (S.econCal?.rows || [])) {
      const date = String(r.date || '').slice(0, 10);
      const title = String(r.event || '').trim();
      if (!date || !title || date < today) continue;
      const key = `${date}|${title.toLowerCase().slice(0, 32)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ date, timeMt: r.event_time_mt || '', title, source: r.source || '', url: r.source_url || '', verified: true, hi: HIGH_IMPACT_RE.test(title) });
    }
    for (const e of (S.econSched?.events || [])) {
      const date = String(e.starts_at || e.date || '').slice(0, 10);
      const title = String(e.title || e.event || '').trim();
      if (!date || !title || date < today) continue;
      const key = `${date}|${title.toLowerCase().slice(0, 32)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ date, timeMt: mtTime(e.starts_at), title, source: e.source || '', url: e.source_url || '', verified: !!e.verified, hi: HIGH_IMPACT_RE.test(title) });
    }
    out.sort((a, b) => a.date.localeCompare(b.date) || a.timeMt.localeCompare(b.timeMt));
    return out;
  }

  function paint() {
    const root = document.getElementById('calendarV3Root');
    if (!root) return;
    if (S.loading && !S.loaded) {
      root.innerHTML = `<div class="cal3-shell"><div class="cal3-panel mu">Loading Economic Releases (12h MT), Event Odds &amp; Earnings…</div></div>`;
      return;
    }

    const today = mtTodayIso();
    const plus14 = new Date(Date.parse(`${today}T12:00:00Z`) + 14 * 86400000).toISOString().slice(0, 10);
    const econAll = mergedEcon();
    const econShown = econAll.filter((e) => {
      if (S.econFilter === 'HIGH') return e.hi;
      if (S.econFilter === 'NEXT14') return e.date <= plus14;
      return true;
    });
    const nextHi = econAll.find((e) => e.hi) || econAll[0] || null;

    const allTopics = S.pm?.topics || [];
    const isMega = (t) => /^(NVDA|AAPL|AMZN|GOOGL|META|TSLA)\b/i.test(t.label || '');
    const topicsShown = allTopics.filter((t) => {
      if (S.oddsFilter === 'MACRO') return !isMega(t);
      if (S.oddsFilter === 'MEGA') return isMega(t);
      return true;
    });

    const q = S.search.trim().toUpperCase();
    const nextErHit = q && S.er?.next_er?.[q] ? S.er.next_er[q] : null;
    const allErRows = S.er?.rows || [];
    const erFiltered = allErRows.filter((r) => {
      const sym = String(r.symbol || '').toUpperCase();
      if (q && !sym.includes(q) && !String(r.name || '').toUpperCase().includes(q)) return false;
      const cap = fin(r.market_cap) ?? (fin(S.mrBy.get(sym)?.cap) != null ? S.mrBy.get(sym).cap * 1e6 : null);
      const isSC = cap != null ? cap < 2e9 : r.cap_bucket === 'small';
      if (S.erBook === 'SC' && !isSC) return false;
      if (S.erBook === 'ML' && isSC) return false;
      if (S.erBook === 'BMO' && r.time !== 'pre-market') return false;
      if (S.erBook === 'AMC' && r.time !== 'after-hours') return false;
      return true;
    });

    const byDay = new Map();
    for (const d of (S.er?.window_days || [])) byDay.set(d, []);
    for (const r of erFiltered) {
      if (!byDay.has(r.report_date)) byDay.set(r.report_date, []);
      byDay.get(r.report_date).push(r);
    }
    for (const list of byDay.values()) {
      list.sort((a, b) => (fin(b.market_cap) || 0) - (fin(a.market_cap) || 0) || String(a.symbol).localeCompare(String(b.symbol)));
    }
    const dayEntries = [...byDay.entries()].filter(([, list]) => list.length > 0);

    root.innerHTML = `<div class="cal3-shell">
      <div class="cal3-panel cal3-bar">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px">
          <b style="color:#fff;font-size:13px">CALENDAR · MACRO, ODDS &amp; EARNINGS</b>
          ${nextHi ? `<span class="mu">Next Key Print: <b class="ema-c">${esc(mtDateLabel(nextHi.date))} · ${esc(nextHi.timeMt || 'TBD')}</b> — <b style="color:#fff">${esc(nextHi.title.slice(0, 48))}</b></span>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
          <input type="text" id="cal3Search" class="cal3-in" placeholder="Lookup ticker ER (3,353)…" value="${esc(S.search)}" autocomplete="off" spellcheck="false">
          ${q ? `<button type="button" class="cal3-chip on" data-cal3-sym="${esc(q)}">Chart ${esc(q)} ↗</button>` : ''}
        </div>
      </div>

      ${q && nextErHit ? `<div class="cal3-panel tabular" style="padding:7px 12px;border-left:2px solid var(--ema-gold);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <span><b style="color:#fff">${esc(q)}</b> next scheduled earnings: <b class="ema-c">${esc(mtDateLabel(nextErHit.date))} (${esc(nextErHit.date)})</b> <span class="mu2">· ${esc(nextErHit.src || 'Finnhub')}</span></span>
        <button type="button" class="cal3-chip on" data-cal3-sym="${esc(q)}">Open ${esc(q)} Chart ↗</button>
      </div>` : ''}

      <div class="cal3-topgrid">
        <section class="cal3-panel">
          <div class="cal3-hd">
            <span class="tt">01 · Economic Releases Ahead (${econShown.length} · 12h MT)</span>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              <button type="button" class="cal3-chip ${S.econFilter === 'NEXT14' ? 'on' : ''}" data-ef="NEXT14">Next 14 Days</button>
              <button type="button" class="cal3-chip ${S.econFilter === 'HIGH' ? 'on' : ''}" data-ef="HIGH">High-Impact</button>
              <button type="button" class="cal3-chip ${S.econFilter === 'ALL' ? 'on' : ''}" data-ef="ALL">All (${econAll.length})</button>
            </div>
          </div>
          <div class="cal3-econ-list tabular">
            ${econShown.map((e) => `<div class="cal3-econ-row ${e.hi ? 'hi' : ''}">
              <b style="color:#e6e8ec">${esc(mtDateLabel(e.date))}</b>
              <span class="${e.hi ? 'ema-c' : 'mu'}">${esc(e.timeMt || 'TBD')}</span>
              <span style="color:#d8dce2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(e.title)}">${esc(e.title)}${e.hi ? '<span class="cal3-tag hi">KEY</span>' : ''}</span>
              <span class="mu2" style="font-size:10.5px">${e.url ? `<a class="cal3-lnk" href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source || 'Agency')} ↗</a>` : esc(e.source || '')}</span>
            </div>`).join('') || '<div class="mu2" style="padding:12px">No upcoming economic releases in this window.</div>'}
          </div>
        </section>

        <section class="cal3-panel">
          <div class="cal3-hd">
            <span class="tt">02 · Event Odds (${topicsShown.length} Topics · Polymarket / Kalshi)</span>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              <button type="button" class="cal3-chip ${S.oddsFilter === 'MACRO' ? 'on' : ''}" data-of="MACRO">Macro (5)</button>
              <button type="button" class="cal3-chip ${S.oddsFilter === 'MEGA' ? 'on' : ''}" data-of="MEGA">Mega-Cap KPIs (6)</button>
              <button type="button" class="cal3-chip ${S.oddsFilter === 'ALL' ? 'on' : ''}" data-of="ALL">All (${allTopics.length})</button>
            </div>
          </div>
          <div class="cal3-odds-grid tabular">
            ${topicsShown.map((t) => {
              const megaSym = isMega(t) ? String(t.label).split(/\s+/)[0] : null;
              const contracts = (t.contracts || []).slice().sort((a, b) => (fin(b.probability_pct) || 0) - (fin(a.probability_pct) || 0)).slice(0, 3);
              return `<div class="cal3-odd-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <b style="color:#fff;font-size:11.5px">${esc(t.label)}</b>
                  ${megaSym ? `<button type="button" class="cal3-chip" data-cal3-sym="${esc(megaSym)}">Chart ${esc(megaSym)} ↗</button>` : `<span class="cal3-tag pm">${esc(contracts[0]?.provider || 'ODDS')}</span>`}
                </div>
                ${contracts.map((c) => {
                  const p = fin(c.probability_pct);
                  const d7 = fin(c.delta_7d_pp);
                  return `<div class="cal3-odd-row">
                    <div style="display:flex;justify-content:space-between;gap:6px">
                      <a class="cal3-lnk" href="${esc(c.source_url || '#')}" target="_blank" rel="noopener" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(c.question)}">${esc(c.contract_label || c.question)}</a>
                      <span style="white-space:nowrap">
                        <b style="color:#fff">${p != null ? p.toFixed(1) + '%' : 'n/a'}</b>
                        ${d7 != null && Math.abs(d7) >= 0.5 ? `<span class="${ud(d7)}" style="font-size:10.5px;margin-left:3px">${sg(d7, 0, 'pp')}</span>` : ''}
                        ${c.volume_24h_usd ? `<span class="mu2" style="font-size:10px;margin-left:4px">${usdVol(c.volume_24h_usd)}</span>` : ''}
                      </span>
                    </div>
                    <div class="cal3-bar-trk"><div class="cal3-bar-fill" style="width:${Math.max(2, Math.min(100, p || 0))}%"></div></div>
                  </div>`;
                }).join('')}
              </div>`;
            }).join('')}
          </div>
        </section>
      </div>

      <section class="cal3-panel">
        <div class="cal3-hd">
          <span class="tt">03 · Earnings Calendar · Next 8 Trading Days (${erFiltered.length} reports${S.er?.next_er_through ? ` · Next-ER search covers 3,353 tickers through ${S.er.next_er_through}` : ''})</span>
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            ${[['ALL', `All (${allErRows.length})`], ['SC', 'Small Cap'], ['ML', 'Mid / Large'], ['BMO', 'Pre-Market'], ['AMC', 'After-Hours']].map(([id, lbl]) => `<button type="button" class="cal3-chip ${S.erBook === id ? 'on' : ''}" data-erb="${id}">${lbl}</button>`).join('')}
          </div>
        </div>
        <div class="cal3-er-days tabular">
          ${dayEntries.map(([day, list]) => `<div class="cal3-er-day">
            <div class="cal3-hd" style="margin-bottom:4px">
              <span class="tt ema-c">${esc(mtDateLabel(day))}</span>
              <span class="sr">${list.length} reports</span>
            </div>
            ${list.slice(0, 22).map((r) => {
              const sym = String(r.symbol || '').toUpperCase();
              const mr = S.mrBy.get(sym);
              const cap = fin(r.market_cap) ?? (fin(mr?.cap) != null ? mr.cap * 1e6 : null);
              const isSC = cap != null ? cap < 2e9 : r.cap_bucket === 'small';
              const ses = r.time === 'pre-market' ? '<span class="cal3-tag bmo">BMO</span>' : r.time === 'after-hours' ? '<span class="cal3-tag amc">AMC</span>' : '';
              return `<div class="cal3-er-row" data-cal3-sym="${esc(sym)}">
                <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                  <b style="color:#fff">${esc(sym)}</b>${ses}${isSC ? '<span class="cal3-tag sc">SC</span>' : ''}
                  <span class="mu2" style="font-size:10.5px;margin-left:4px">${capFmt(cap)}</span>
                </div>
                <span class="mu2" style="font-size:10.5px">${r.eps_forecast != null ? 'EPS ' + (r.eps_forecast < 0 ? MINUS : '') + '$' + Math.abs(r.eps_forecast).toFixed(2) : ''}</span>
                <span class="ema-c" style="font-weight:700">${fin(mr?.x) != null ? sg(mr.x, 1, '×') : ''}</span>
              </div>`;
            }).join('')}
          </div>`).join('') || '<div class="mu2" style="padding:14px">No scheduled earnings match this filter in the current 8-day window. Use the search box above to check any of 3,353 stocks through March 2027.</div>'}
        </div>
      </section>

      <div class="cal3-modal-bg" id="cal3ModalBg" ${S.modalSym ? '' : 'hidden'}>
        <div class="cal3-modal">
          <div class="cal3-mhead">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <b id="cal3ModSym" style="font-size:17px;color:#fff">${esc(S.modalSym || '')}</b>
              <span id="cal3ModMeta" class="mu tabular" style="font-size:12px"></span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
              ${['2M', '10M', '1H', 'D'].map((tf) => `<button type="button" class="cal3-chip ${S.modalTf === tf ? 'on' : ''}" data-cal3-tf="${tf}">${tf}</button>`).join('')}
              <button type="button" class="cal3-chip" id="cal3ModWatch">Open in Watchlist ↗</button>
              <button type="button" class="cal3-chip" id="cal3ModClose">× Close</button>
            </div>
          </div>
          <div class="cal3-mchart" id="cal3ModChart"></div>
        </div>
      </div>
    </div>`;

    if (S.modalSym) paintModal();
  }

  async function paintModalChart() {
    const host = document.getElementById('cal3ModChart');
    if (!host || !S.modalSym) return;
    const sym = S.modalSym, tf = S.modalTf;
    document.querySelectorAll('#cal3ModalBg [data-cal3-tf]').forEach((b) => b.classList.toggle('on', b.dataset.cal3Tf === tf));
    if (typeof window.radarFetchBars !== 'function') {
      host.innerHTML = '<div style="padding:20px;color:#9aa1a9">Chart feed not ready.</div>';
      return;
    }
    host.innerHTML = '<div style="padding:20px;color:#9aa1a9">Loading TradingView chart…</div>';
    try {
      const raw = await window.radarFetchBars(sym, tf);
      if (S.modalSym !== sym || S.modalTf !== tf) return;
      attachChart(host, normalizeBars(raw), { tf, ticker: sym, key: `cal3:${sym}`, fills: [], note: '' });
    } catch (e) {
      if (S.modalSym === sym) host.innerHTML = `<div style="padding:20px;color:#c46b72">${esc(e?.message || 'Chart unavailable.')}</div>`;
    }
  }

  function paintModal() {
    const bg = document.getElementById('cal3ModalBg');
    if (!bg) return;
    if (!S.modalSym) { bg.hidden = true; return; }
    bg.hidden = false;
    const sym = S.modalSym;
    const mr = S.mrBy.get(sym);
    const erRow = (S.er?.rows || []).find((r) => String(r.symbol).toUpperCase() === sym);
    const nxt = S.er?.next_er?.[sym];
    const meta = document.getElementById('cal3ModMeta');
    if (meta) {
      const bits = [];
      if (erRow) bits.push(`ER <b class="ema-c">${esc(mtDateLabel(erRow.report_date))}</b>${erRow.time ? ' (' + esc(erRow.time) + ')' : ''}`);
      else if (nxt) bits.push(`Next ER <b class="ema-c">${esc(mtDateLabel(nxt.date))}</b>`);
      if (erRow?.eps_forecast != null) bits.push(`EPS Est ${erRow.eps_forecast < 0 ? MINUS : ''}$${Math.abs(erRow.eps_forecast).toFixed(2)}`);
      if (mr) bits.push(`${px(mr.c)} · 1d <b class="${ud(mr.d1)}">${sg(mr.d1, 1)}</b> · 8EMA × ATR <b class="ema-c">${sg(mr.x, 2, '×')}</b>`);
      meta.innerHTML = bits.join(' · ');
    }
    paintModalChart();
  }

  async function loadAll() {
    S.loading = true;
    paint();
    const get = (p) => fetch(p, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    try {
      const [ec, es, pm, er, mr] = await Promise.all([
        get('./data/econ-calendar.json'),
        get('./data/econ-schedule.json'),
        get('./data/prediction-markets.json'),
        get('./data/earnings-consensus.json'),
        get('./data/mrmap.json'),
      ]);
      S.econCal = ec; S.econSched = es; S.pm = pm; S.er = er;
      if (mr?.cols && mr?.rows) {
        const cols = mr.cols, bk = mr.buckets || ['MICRO', 'SMALL', 'MID', 'LARGE'];
        for (const r of mr.rows) {
          const o = {};
          cols.forEach((c, i) => { o[c] = r[i]; });
          o.bkt = bk[o.bkt] ?? String(o.bkt);
          S.mrBy.set(String(o.t).toUpperCase(), o);
        }
      }
      S.loaded = true;
    } finally {
      S.loading = false;
      paint();
    }
  }

  function mount() {
    if (S.mounted) return;
    const root = document.getElementById('calendarV3Root');
    if (!root) return;
    S.mounted = true;
    if (!document.getElementById('calendar-v3-css')) {
      const st = document.createElement('style');
      st.id = 'calendar-v3-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    root.addEventListener('click', (e) => {
      const ef = e.target.closest('[data-ef]');
      if (ef) { S.econFilter = ef.dataset.ef; paint(); return; }
      const of = e.target.closest('[data-of]');
      if (of) { S.oddsFilter = of.dataset.of; paint(); return; }
      const erb = e.target.closest('[data-erb]');
      if (erb) { S.erBook = erb.dataset.erb; paint(); return; }
      const symEl = e.target.closest('[data-cal3-sym]');
      if (symEl) { S.modalSym = String(symEl.dataset.cal3Sym || '').toUpperCase(); paintModal(); return; }
      const tfBtn = e.target.closest('[data-cal3-tf]');
      if (tfBtn) { S.modalTf = tfBtn.dataset.cal3Tf; paintModalChart(); return; }
      if (e.target.id === 'cal3ModClose' || e.target.id === 'cal3ModalBg') { S.modalSym = null; paintModal(); return; }
      if (e.target.id === 'cal3ModWatch' && S.modalSym) {
        const sym = S.modalSym; S.modalSym = null; paintModal();
        const btn = document.querySelector('.view-tab[data-view="today"]');
        if (btn) btn.click();
        setTimeout(() => { if (typeof window.radarSelectWatchlistTicker === 'function') window.radarSelectWatchlistTicker(sym); }, 80);
      }
    });

    root.addEventListener('input', (e) => {
      if (e.target.id === 'cal3Search') {
        const pos = e.target.selectionStart;
        S.search = e.target.value;
        paint();
        const el = document.getElementById('cal3Search');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch {} }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.modalSym) { S.modalSym = null; paintModal(); }
    });

    const panel = document.getElementById('view-calendar');
    const maybeLoad = () => {
      if (panel && !panel.hidden && !S.loaded && !S.loading) loadAll();
    };
    const obs = new MutationObserver(maybeLoad);
    if (panel) obs.observe(panel, { attributes: true, attributeFilter: ['hidden', 'class'] });
    maybeLoad();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}
