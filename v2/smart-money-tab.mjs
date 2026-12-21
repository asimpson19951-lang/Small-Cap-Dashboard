// smart-money-tab.mjs: Smart Money V3 — Insider Clusters, Big Singles, Activist 13D/13G, 13F Superinvestors & Congress (Dec 20, 2026)
// Flat muted charcoal skin matching Watchlist V3, Breadth V3, Social V1 & Gamma V3.
// Reads ./data/smartmoney.json (fresh Dec 18) + ./data/mrmap.json (8EMA x ATR, 1d/5d %, cap). Click any ticker for TradingView chart + footprint.
import { attachChart, normalizeBars } from './chart-core.mjs?v=V2.27.0';

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const MINUS = '−';

const fin = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sg = (v, d = 1, u = '%') => { v = fin(v); return v == null ? 'n/a' : `${v > 0.004 ? '+' : v < -0.004 ? MINUS : ''}${Math.abs(v).toFixed(d)}${u}`; };
const ud = (v) => { v = fin(v); return v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? 'pos' : 'neg'; };
const px = (v) => { v = fin(v); return v == null ? 'n/a' : `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`; };
const usd = (v) => {
  v = fin(v);
  if (v == null) return 'n/a';
  const a = Math.abs(v), s = v < 0 ? MINUS : '';
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3)}K`;
  return `${s}$${Math.round(a)}`;
};

const CSS = `
#view-smartmoney {
  --ema-gold: #c98c32;
  --ema-border: #9e6c24;
  --bb-purple: #711e7f;
  --bb-purple-hi: #9d46ad;
  background: #0b0d10;
  color: #e6e8ec;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  -webkit-font-smoothing: antialiased;
}
#view-smartmoney #smRoot, #view-smartmoney #r3Smart, #view-smartmoney .r3-host, #view-smartmoney .sk-secbar { display: none !important; }
#view-smartmoney * { box-sizing: border-box; }
#view-smartmoney .tabular { font-variant-numeric: tabular-nums; }
#view-smartmoney .pos { color: #5ea87e !important; }
#view-smartmoney .neg { color: #c46b72 !important; }
#view-smartmoney .warn { color: #c9b56c !important; }
#view-smartmoney .ema-c { color: var(--ema-gold) !important; }
#view-smartmoney .bb-c { color: var(--bb-purple-hi) !important; }
#view-smartmoney .mu { color: #9aa1a9; }
#view-smartmoney .mu2 { color: #8d949e; }

#view-smartmoney .sm3-shell { width: 100%; padding: 8px 10px 20px; display: flex; flex-direction: column; gap: 9px; }
#view-smartmoney .sm3-panel { background: #101318; border: 1px solid #242933; border-radius: 6px; padding: 10px 12px; }
#view-smartmoney .sm3-sub { background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 10px; }
#view-smartmoney .sm3-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
#view-smartmoney .sm3-hd .tt { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #e6e8ec; }
#view-smartmoney .sm3-hd .sr { font-size: 11px; color: #8d949e; }

#view-smartmoney .sm3-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 8px 12px; }
#view-smartmoney .sm3-in {
  background: #15181e; border: 1px solid #2c313a; color: #fff; border-radius: 4px;
  padding: 4px 9px; font-size: 12px; outline: none; width: 165px;
}
#view-smartmoney .sm3-in:focus { border-color: var(--ema-gold); }
#view-smartmoney .sm3-chip {
  all: unset; cursor: pointer; background: #15181e; border: 1px solid #2c313a; color: #cfd3d8;
  border-radius: 4px; padding: 3px 9px; font-size: 11.5px; font-weight: 500; white-space: nowrap;
}
#view-smartmoney .sm3-chip:hover { border-color: #4b525e; color: #fff; }
#view-smartmoney .sm3-chip.on { background: #232830; border-color: var(--ema-gold); color: #fff; font-weight: 600; }

#view-smartmoney .sm3-tag {
  display: inline-block; font-size: 9.5px; font-weight: 700; padding: 1px 5px; border-radius: 3px;
  border: 1px solid #2e343e; background: #1b1f26; color: #aeb5bf; margin-left: 4px; vertical-align: middle;
}
#view-smartmoney .sm3-tag.sc { border-color: rgba(201,140,50,0.45); color: #d89b44; }
#view-smartmoney .sm3-tag.act { background: rgba(201,140,50,0.16); border-color: rgba(201,140,50,0.5); color: #e2a853; }
#view-smartmoney .sm3-tag.buy { background: rgba(94,168,126,0.14); border-color: rgba(94,168,126,0.42); color: #6eb88d; }
#view-smartmoney .sm3-tag.sell { background: rgba(196,107,114,0.14); border-color: rgba(196,107,114,0.42); color: #d27c83; }
#view-smartmoney .sm3-tag.dem { border-color: #3a5683; color: #8cb2e6; }
#view-smartmoney .sm3-tag.rep { border-color: #7a3e44; color: #d78a91; }

#view-smartmoney .sm3-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 8px; }
#view-smartmoney .sm3-kpi { background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 10px; }
#view-smartmoney .sm3-kpi .k { font-size: 10px; color: #8d949e; text-transform: uppercase; letter-spacing: 0.04em; }
#view-smartmoney .sm3-kpi .v { font-size: 16px; font-weight: 700; color: #fff; margin-top: 2px; }
#view-smartmoney .sm3-kpi .s { font-size: 10.5px; color: #8d949e; margin-top: 2px; }

#view-smartmoney .sm3-mr-strip { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
#view-smartmoney .sm3-mr-pill {
  flex: 0 0 auto; cursor: pointer; background: #14171c; border: 1px solid #262c37; border-left: 2px solid var(--ema-gold);
  border-radius: 4px; padding: 5px 9px; font-size: 11.5px; display: flex; align-items: center; gap: 7px;
}
#view-smartmoney .sm3-mr-pill:hover { border-color: var(--ema-gold); background: #191d25; }

#view-smartmoney .sm3-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
#view-smartmoney .sm3-tbl-wrap { overflow: auto; max-height: 560px; border: 1px solid #20252f; border-radius: 4px; }
#view-smartmoney table.sm3-tbl { width: 100%; border-collapse: collapse; font-size: 11.5px; }
#view-smartmoney table.sm3-tbl thead th {
  position: sticky; top: 0; z-index: 2; background: #151920; color: #9aa1a9;
  font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em;
  padding: 6px 7px; border-bottom: 1px solid #272d38; text-align: right; white-space: nowrap;
}
#view-smartmoney table.sm3-tbl thead th:first-child, #view-smartmoney table.sm3-tbl thead th.l { text-align: left; }
#view-smartmoney table.sm3-tbl tbody tr { border-bottom: 1px solid #1b2029; cursor: pointer; }
#view-smartmoney table.sm3-tbl tbody tr:hover { background: #171b22; }
#view-smartmoney table.sm3-tbl tbody td { padding: 5px 7px; text-align: right; white-space: nowrap; }
#view-smartmoney table.sm3-tbl tbody td:first-child, #view-smartmoney table.sm3-tbl tbody td.l { text-align: left; }
#view-smartmoney a.sm3-lnk { color: #9aa1a9; text-decoration: none; }
#view-smartmoney a.sm3-lnk:hover { color: #fff; text-decoration: underline; }

/* Chart + Footprint Modal */
#view-smartmoney .sm3-modal-bg {
  position: fixed; inset: 0; background: rgba(5, 7, 10, 0.8); z-index: 9998;
  display: flex; align-items: center; justify-content: center; padding: 14px;
}
#view-smartmoney .sm3-modal-bg[hidden] { display: none !important; }
#view-smartmoney .sm3-modal {
  width: min(1180px, 96vw); height: min(740px, 90vh); background: #101318;
  border: 1px solid #2d3340; border-radius: 8px; display: flex; flex-direction: column; overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
}
#view-smartmoney .sm3-mhead {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 9px 14px; border-bottom: 1px solid #232833; background: #13171d;
}
#view-smartmoney .sm3-mbody { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(300px, 0.85fr); }
#view-smartmoney .sm3-mchart { min-height: 0; background: #000; position: relative; border-right: 1px solid #222732; }
#view-smartmoney .sm3-mside { overflow-y: auto; padding: 11px 12px; display: flex; flex-direction: column; gap: 9px; font-size: 12px; }

@media (max-width: 1080px) {
  #view-smartmoney .sm3-grid2, #view-smartmoney .sm3-mbody { grid-template-columns: 1fr; }
}
`;

if (hasDom) {
  const S = {
    mounted: false,
    loading: false,
    data: null,
    mrBy: new Map(),
    view: 'OVERVIEW', // OVERVIEW | CLUSTERS | SINGLES | SCHED13 | F13 | CONGRESS
    book: 'ALL',      // ALL | SC | ML
    stretch: 'ALL',   // ALL | OVERSOLD | STRETCHED
    search: '',
    limit: 60,
    modalSym: null,
    modalTf: 'D',
  };

  function isSC(row, mr) {
    const cap = fin(row?.market_cap) ?? (fin(mr?.cap) != null ? mr.cap * 1e6 : null);
    if (cap != null) return cap < 2e9;
    const b = String(row?.bucket || row?.cap_tag || mr?.bkt || '').toLowerCase();
    return b === 'ms' || b === 'small' || b === 'micro';
  }

  function passFilters(ticker, row, extraText = '') {
    const t = String(ticker || '').toUpperCase();
    const mr = S.mrBy.get(t);
    const q = S.search.trim().toUpperCase();
    if (q && !t.includes(q) && !String(extraText || '').toUpperCase().includes(q)) return false;
    const sc = isSC(row, mr);
    if (S.book === 'SC' && !sc) return false;
    if (S.book === 'ML' && sc) return false;
    const x8 = fin(mr?.x);
    if (S.stretch === 'OVERSOLD' && !(x8 != null && x8 <= -1.0)) return false;
    if (S.stretch === 'STRETCHED' && !(x8 != null && x8 >= 1.5)) return false;
    return true;
  }

  function x8Cell(t) {
    const mr = S.mrBy.get(String(t || '').toUpperCase());
    const x = fin(mr?.x);
    return x != null ? `<b class="ema-c">${sg(x, 2, '×')}</b>` : '<span class="mu2">—</span>';
  }

  function capBadge(row, t) {
    const mr = S.mrBy.get(String(t || '').toUpperCase());
    const sc = isSC(row, mr);
    return sc ? '<span class="sm3-tag sc">SC</span>' : '<span class="sm3-tag">ML</span>';
  }

  function renderClustersTable(rows, maxN) {
    const sliced = rows.slice(0, maxN);
    return `<div class="sm3-tbl-wrap"><table class="sm3-tbl tabular">
      <thead><tr><th class="l">Ticker</th><th class="l">Insiders / Titles</th><th>Total $</th><th>Avg Buy</th><th>vs Buy</th><th>8EMA × ATR</th><th>Filed</th></tr></thead>
      <tbody>${sliced.map((r) => {
        const mr = S.mrBy.get(r.ticker);
        const cur = fin(r.mr?.last) ?? fin(mr?.c);
        const vsBuy = fin(r.mr?.vs_avg_buy_pct) ?? (cur && fin(r.avg_price) ? ((cur / r.avg_price) - 1) * 100 : null);
        return `<tr data-sm3-sym="${esc(r.ticker)}">
          <td class="l"><b style="color:#fff">${esc(r.ticker)}</b>${capBadge(r, r.ticker)}</td>
          <td class="l mu">${r.n_insiders || 1} ins · ${r.n_buys || 1} buys <span class="mu2">(${esc((r.titles || []).slice(0, 3).join(', '))})</span></td>
          <td class="pos"><b>${usd(r.total_usd)}</b></td>
          <td>${px(r.avg_price)}</td>
          <td class="${ud(vsBuy)}">${sg(vsBuy, 1)}</td>
          <td>${x8Cell(r.ticker)}</td>
          <td class="mu2">${esc(r.last_filed || r.window_end || '')}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="7" class="mu2" style="text-align:center;padding:16px">No matching insider buys.</td></tr>'}</tbody>
    </table></div>`;
  }

  function renderSched13Table(rows, maxN) {
    const sliced = rows.slice(0, maxN);
    return `<div class="sm3-tbl-wrap"><table class="sm3-tbl tabular">
      <thead><tr><th class="l">Ticker</th><th class="l">Form &amp; Filer</th><th>Stake %</th><th>Since Filed</th><th>8EMA × ATR</th><th>Filed</th></tr></thead>
      <tbody>${sliced.map((r) => `
        <tr data-sm3-sym="${esc(r.ticker)}">
          <td class="l"><b style="color:#fff">${esc(r.ticker)}</b>${r.activist ? '<span class="sm3-tag act">13D ACT</span>' : '<span class="sm3-tag">13G</span>'}${capBadge(r, r.ticker)}</td>
          <td class="l mu">${esc((r.filer || '').slice(0, 30))}</td>
          <td><b>${r.percent_class != null ? r.percent_class.toFixed(1) + '%' : 'n/a'}</b></td>
          <td class="${ud(r.mr?.since_filed_pct)}">${sg(r.mr?.since_filed_pct, 1)}</td>
          <td>${x8Cell(r.ticker)}</td>
          <td class="mu2">${esc(r.filed_day || '')}</td>
        </tr>`).join('') || '<tr><td colspan="6" class="mu2" style="text-align:center;padding:16px">No matching 13D/13G stakes.</td></tr>'}</tbody>
    </table></div>`;
  }

  function renderF13Table(rows, maxN) {
    const sliced = rows.slice(0, maxN);
    return `<div class="sm3-tbl-wrap"><table class="sm3-tbl tabular">
      <thead><tr><th class="l">Ticker</th><th class="l">Superinvestor</th><th>Action</th><th>Move $</th><th>% Port</th><th>vs QE</th><th>8EMA × ATR</th></tr></thead>
      <tbody>${sliced.map((r) => {
        const act = String(r.change || r.activity || '').toUpperCase();
        const actCls = act === 'NEW' || act === 'ADDED' ? 'buy' : act === 'EXITED' || act === 'TRIMMED' ? 'sell' : '';
        return `<tr data-sm3-sym="${esc(r.ticker)}">
          <td class="l"><b style="color:#fff">${esc(r.ticker)}</b>${capBadge(r, r.ticker)}</td>
          <td class="l mu">${esc((r.manager || '').slice(0, 26))}</td>
          <td><span class="sm3-tag ${actCls}">${esc(act)}</span></td>
          <td><b>${usd(r.move_usd)}</b></td>
          <td class="mu">${r.pct_of_portfolio != null ? r.pct_of_portfolio.toFixed(1) + '%' : 'n/a'}</td>
          <td class="${ud(r.vs_qe_price_pct)}">${sg(r.vs_qe_price_pct, 1)}</td>
          <td>${x8Cell(r.ticker)}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="7" class="mu2" style="text-align:center;padding:16px">No matching 13F moves.</td></tr>'}</tbody>
    </table></div>`;
  }

  function renderCongressTable(rows, maxN) {
    const sliced = rows.slice(0, maxN);
    return `<div class="sm3-tbl-wrap"><table class="sm3-tbl tabular">
      <thead><tr><th class="l">Ticker</th><th class="l">Member</th><th>Side</th><th>Size</th><th>Since Trade</th><th>8EMA × ATR</th><th>Trade Date</th></tr></thead>
      <tbody>${sliced.map((r) => {
        const isBuy = String(r.type || '').toLowerCase().includes('buy') || String(r.type || '').toLowerCase().includes('purch');
        const pCls = r.party === 'D' ? 'dem' : r.party === 'R' ? 'rep' : '';
        return `<tr data-sm3-sym="${esc(r.ticker)}">
          <td class="l"><b style="color:#fff">${esc(r.ticker)}</b>${capBadge(r, r.ticker)}</td>
          <td class="l mu">${esc((r.member || '').slice(0, 22))}<span class="sm3-tag ${pCls}">${esc((r.party || '') + '-' + (r.state || ''))}</span></td>
          <td><span class="sm3-tag ${isBuy ? 'buy' : 'sell'}">${isBuy ? 'BUY' : 'SELL'}</span></td>
          <td><b>${usd(r.amount_low)}–${usd(r.amount_high)}</b></td>
          <td class="${ud(r.pct_since_trade)}">${sg(r.pct_since_trade, 1)}</td>
          <td>${x8Cell(r.ticker)}</td>
          <td class="mu2">${esc(r.trade_date || '')}${r.pdf ? ` <a class="sm3-lnk" href="${esc(r.pdf)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">PDF</a>` : ''}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="7" class="mu2" style="text-align:center;padding:16px">No matching Congress trades.</td></tr>'}</tbody>
    </table></div>`;
  }

  function paint() {
    const root = document.getElementById('sm2Root');
    if (!root) return;
    if (S.loading && !S.data) {
      root.innerHTML = `<div class="sm3-shell"><div class="sm3-panel mu">Loading Smart Money (Insiders, 13D/13G, 13F, Congress)…</div></div>`;
      return;
    }
    if (!S.data) {
      root.innerHTML = `<div class="sm3-shell"><div class="sm3-panel neg">Smart Money snapshot unavailable.</div></div>`;
      return;
    }

    const clusters = (S.data.clusters?.rows || []).filter((r) => passFilters(r.ticker, r, `${r.issuer_name} ${(r.insiders || []).map((i) => i.name).join(' ')}`))
      .sort((a, b) => String(b.last_filed || '').localeCompare(String(a.last_filed || '')) || (fin(b.total_usd) || 0) - (fin(a.total_usd) || 0));
    const singles = (S.data.singles?.rows || []).filter((r) => passFilters(r.ticker, r, r.issuer_name))
      .sort((a, b) => (fin(b.total_usd) || 0) - (fin(a.total_usd) || 0));
    const sched13 = (S.data.sched13?.rows || []).filter((r) => passFilters(r.ticker, r, `${r.subject_name} ${r.filer}`))
      .sort((a, b) => (b.activist ? 1 : 0) - (a.activist ? 1 : 0) || String(b.filed_day || '').localeCompare(String(a.filed_day || '')));
    const f13 = (S.data.f13?.rows || []).filter((r) => passFilters(r.ticker, r, `${r.name} ${r.manager}`))
      .sort((a, b) => (fin(b.move_usd) || 0) - (fin(a.move_usd) || 0));
    const congress = (S.data.politicians?.rows || []).filter((r) => passFilters(r.ticker, r, `${r.member} ${r.company}`))
      .sort((a, b) => String(b.trade_date || '').localeCompare(String(a.trade_date || '')));

    const activists = sched13.filter((r) => r.activist);
    const totalClusterUsd = clusters.reduce((s, r) => s + (fin(r.total_usd) || 0), 0);

    // Oversold Mean-Reversion + Smart Money Overlap (recent cluster buy OR 13D activist AND sitting <= -1.0 ATR below 8 EMA)
    const overlapMap = new Map();
    for (const r of clusters) {
      const mr = S.mrBy.get(r.ticker);
      if (fin(mr?.x) != null && mr.x <= -1.0 && !overlapMap.has(r.ticker)) {
        overlapMap.set(r.ticker, { t: r.ticker, x8: mr.x, tag: `Cluster ${usd(r.total_usd)}`, sc: isSC(r, mr) });
      }
    }
    for (const r of activists) {
      const mr = S.mrBy.get(r.ticker);
      if (fin(mr?.x) != null && mr.x <= -1.0 && !overlapMap.has(r.ticker)) {
        overlapMap.set(r.ticker, { t: r.ticker, x8: mr.x, tag: `13D ${r.percent_class?.toFixed(0)}%`, sc: isSC(r, mr) });
      }
    }
    const overlaps = [...overlapMap.values()].sort((a, b) => a.x8 - b.x8).slice(0, 16);

    const views = [
      ['OVERVIEW', 'Overview'],
      ['CLUSTERS', `Insider Clusters (${clusters.length})`],
      ['SINGLES', `Big Single Buys (${singles.length})`],
      ['SCHED13', `13D / 13G (${sched13.length})`],
      ['F13', `13F Funds (${f13.length})`],
      ['CONGRESS', `Congress (${congress.length})`],
    ];

    let bodyHtml = '';
    if (S.view === 'OVERVIEW') {
      bodyHtml = `
        <div class="sm3-grid2">
          <div class="sm3-panel">
            <div class="sm3-hd">
              <span class="tt">01 · Latest Insider Buying Clusters</span>
              <button type="button" class="sm3-chip" data-sm3-view="CLUSTERS">View all ${clusters.length} →</button>
            </div>
            ${renderClustersTable(clusters, 18)}
          </div>
          <div class="sm3-panel">
            <div class="sm3-hd">
              <span class="tt">02 · Activist 13D &amp; Big 13G Stakes (${activists.length} Activist)</span>
              <button type="button" class="sm3-chip" data-sm3-view="SCHED13">View all ${sched13.length} →</button>
            </div>
            ${renderSched13Table(sched13, 18)}
          </div>
        </div>
        <div class="sm3-grid2">
          <div class="sm3-panel">
            <div class="sm3-hd">
              <span class="tt">03 · Superinvestor 13F Conviction Moves (${esc(S.data.f13?.quarter || 'Latest Q')})</span>
              <button type="button" class="sm3-chip" data-sm3-view="F13">View all ${f13.length} →</button>
            </div>
            ${renderF13Table(f13, 16)}
          </div>
          <div class="sm3-panel">
            <div class="sm3-hd">
              <span class="tt">04 · Latest Congress Trades (House PTR)</span>
              <button type="button" class="sm3-chip" data-sm3-view="CONGRESS">View all ${congress.length} →</button>
            </div>
            ${renderCongressTable(congress, 16)}
          </div>
        </div>`;
    } else if (S.view === 'CLUSTERS') {
      bodyHtml = `<div class="sm3-panel"><div class="sm3-hd"><span class="tt">Insider Buying Clusters (${clusters.length})</span><span class="sr">Click any row for TradingView chart + insider detail</span></div>${renderClustersTable(clusters, 200)}</div>`;
    } else if (S.view === 'SINGLES') {
      bodyHtml = `<div class="sm3-panel"><div class="sm3-hd"><span class="tt">Large Single-Insider Buys (${singles.length})</span><span class="sr">Sorted by total $ bought</span></div>${renderClustersTable(singles, 200)}</div>`;
    } else if (S.view === 'SCHED13') {
      bodyHtml = `<div class="sm3-panel"><div class="sm3-hd"><span class="tt">Schedule 13D Activists &amp; 13G Passive Stakes (${sched13.length})</span><span class="sr">Activist 13D pinned on top</span></div>${renderSched13Table(sched13, 250)}</div>`;
    } else if (S.view === 'F13') {
      bodyHtml = `<div class="sm3-panel"><div class="sm3-hd"><span class="tt">Superinvestor 13F Moves (${f13.length})</span><span class="sr">Sorted by move $</span></div>${renderF13Table(f13, 250)}</div>`;
    } else if (S.view === 'CONGRESS') {
      bodyHtml = `<div class="sm3-panel"><div class="sm3-hd"><span class="tt">Congress House PTR Trades (${congress.length})</span><span class="sr">Newest trade date first</span></div>${renderCongressTable(congress, 250)}</div>`;
    }

    root.innerHTML = `<div class="sm3-shell">
      <div class="sm3-panel sm3-bar">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${views.map(([id, lbl]) => `<button type="button" class="sm3-chip ${S.view === id ? 'on' : ''}" data-sm3-view="${id}">${lbl}</button>`).join('')}
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <input type="text" class="sm3-in" id="sm3Search" placeholder="Search ticker, fund, filer…" value="${esc(S.search)}" autocomplete="off">
          ${[['ALL', 'All Caps'], ['SC', 'Small Cap'], ['ML', 'Mid / Large']].map(([id, lbl]) => `<button type="button" class="sm3-chip ${S.book === id ? 'on' : ''}" data-sm3-book="${id}">${lbl}</button>`).join('')}
          ${[['ALL', 'Any Stretch'], ['OVERSOLD', 'Oversold ≤−1×'], ['STRETCHED', 'Extended ≥+1.5×']].map(([id, lbl]) => `<button type="button" class="sm3-chip ${S.stretch === id ? 'on' : ''}" data-sm3-str="${id}">${lbl}</button>`).join('')}
        </div>
      </div>

      <div class="sm3-kpis tabular">
        <div class="sm3-kpi"><div class="k">Insider Clusters</div><div class="v pos">${clusters.length}</div><div class="s">Total bought: ${usd(totalClusterUsd)}</div></div>
        <div class="sm3-kpi"><div class="k">Activist 13D Filings</div><div class="v ema-c">${activists.length}</div><div class="s">Out of ${sched13.length} total 13D/13G stakes</div></div>
        <div class="sm3-kpi"><div class="k">13F Superinvestor Moves</div><div class="v">${f13.length}</div><div class="s">${esc(S.data.f13?.quarter || 'Quarterly 13F')}</div></div>
        <div class="sm3-kpi"><div class="k">Congress Trades</div><div class="v">${congress.length}</div><div class="s">Built ${esc(S.data.built_mt || '')}</div></div>
      </div>

      ${overlaps.length ? `
        <div class="sm3-panel" style="padding:7px 10px">
          <div class="sm3-hd" style="margin-bottom:5px">
            <span class="tt">Mean-Reversion + Smart Money Overlap (Oversold ≤ −1.0× ATR below 8 EMA with Insider Cluster or 13D)</span>
            <span class="sr">${overlaps.length} names · Click to open TradingView chart</span>
          </div>
          <div class="sm3-mr-strip tabular">
            ${overlaps.map((o) => `<div class="sm3-mr-pill" data-sm3-sym="${esc(o.t)}">
              <b style="color:#fff">${esc(o.t)}</b>${o.sc ? '<span class="sm3-tag sc">SC</span>' : ''}
              <span class="ema-c"><b>${sg(o.x8, 2, '×')}</b></span>
              <span class="mu2">${esc(o.tag)}</span>
            </div>`).join('')}
          </div>
        </div>
      ` : ''}

      ${bodyHtml}

      <div class="sm3-modal-bg" id="sm3ModalBg" ${S.modalSym ? '' : 'hidden'}>
        <div class="sm3-modal">
          <div class="sm3-mhead">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <b id="sm3ModSym" style="font-size:17px;color:#fff">${esc(S.modalSym || '')}</b>
              <span id="sm3ModMeta" class="mu tabular" style="font-size:12px"></span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
              ${['2M', '10M', '1H', 'D'].map((tf) => `<button type="button" class="sm3-chip ${S.modalTf === tf ? 'on' : ''}" data-sm3-tf="${tf}">${tf}</button>`).join('')}
              <button type="button" class="sm3-chip" id="sm3ModWatch">Open in Watchlist ↗</button>
              <button type="button" class="sm3-chip" id="sm3ModClose">× Close</button>
            </div>
          </div>
          <div class="sm3-mbody">
            <div class="sm3-mchart" id="sm3ModChart"></div>
            <div class="sm3-mside" id="sm3ModSide"></div>
          </div>
        </div>
      </div>
    </div>`;

    if (S.modalSym) paintModal();
  }

  async function paintModalChart() {
    const host = document.getElementById('sm3ModChart');
    if (!host || !S.modalSym) return;
    const sym = S.modalSym, tf = S.modalTf;
    document.querySelectorAll('#sm3ModalBg [data-sm3-tf]').forEach((b) => b.classList.toggle('on', b.dataset.sm3Tf === tf));
    if (typeof window.radarFetchBars !== 'function') {
      host.innerHTML = '<div style="padding:20px;color:#9aa1a9">Chart feed not ready.</div>';
      return;
    }
    host.innerHTML = '<div style="padding:20px;color:#9aa1a9">Loading TradingView chart…</div>';
    try {
      const raw = await window.radarFetchBars(sym, tf);
      if (S.modalSym !== sym || S.modalTf !== tf) return;
      attachChart(host, normalizeBars(raw), { tf, ticker: sym, key: `sm3:${sym}`, fills: [], note: '' });
    } catch (e) {
      if (S.modalSym === sym) host.innerHTML = `<div style="padding:20px;color:#c46b72">${esc(e?.message || 'Chart unavailable.')}</div>`;
    }
  }

  function paintModalSide() {
    const side = document.getElementById('sm3ModSide');
    if (!side || !S.modalSym || !S.data) return;
    const sym = S.modalSym;
    const cl = (S.data.clusters?.rows || []).filter((r) => r.ticker === sym);
    const sgB = (S.data.singles?.rows || []).filter((r) => r.ticker === sym);
    const s13 = (S.data.sched13?.rows || []).filter((r) => r.ticker === sym);
    const f13 = (S.data.f13?.rows || []).filter((r) => r.ticker === sym);
    const pol = (S.data.politicians?.rows || []).filter((r) => r.ticker === sym);

    const blocks = [];
    if (cl.length || sgB.length) {
      blocks.push(`<div class="sm3-sub"><div class="sm3-hd" style="margin-bottom:4px"><span class="tt">Insider Form 4 Buying</span></div>
        ${[...cl, ...sgB].map((r) => `<div style="margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid #20252f">
          <div><b class="pos">${usd(r.total_usd)}</b> · ${r.n_buys} buys @ ${px(r.avg_price)} <span class="mu2">(${esc(r.last_filed)})</span></div>
          <div class="mu2" style="font-size:11px;margin-top:2px">${(r.insiders || []).slice(0, 4).map((i) => `${esc(i.name)} (${esc((i.titles || []).join('/'))} · ${usd(i.value_usd)})`).join(' · ')}</div>
        </div>`).join('')}</div>`);
    }
    if (s13.length) {
      blocks.push(`<div class="sm3-sub"><div class="sm3-hd" style="margin-bottom:4px"><span class="tt">13D / 13G Stakes</span></div>
        ${s13.slice(0, 6).map((r) => `<div style="margin-bottom:5px"><span class="sm3-tag ${r.activist ? 'act' : ''}">${esc(r.family)}</span> <b>${esc(r.filer)}</b> · ${r.percent_class?.toFixed(1)}% <span class="mu2">(${esc(r.filed_day)})</span></div>`).join('')}</div>`);
    }
    if (f13.length) {
      blocks.push(`<div class="sm3-sub"><div class="sm3-hd" style="margin-bottom:4px"><span class="tt">13F Superinvestors</span></div>
        ${f13.slice(0, 6).map((r) => `<div style="margin-bottom:5px"><b>${esc(r.manager)}</b> · <span class="sm3-tag">${esc(r.change)}</span> ${usd(r.move_usd)} (${r.pct_of_portfolio?.toFixed(1)}% port)</div>`).join('')}</div>`);
    }
    if (pol.length) {
      blocks.push(`<div class="sm3-sub"><div class="sm3-hd" style="margin-bottom:4px"><span class="tt">Congress PTR Trades</span></div>
        ${pol.slice(0, 6).map((r) => `<div style="margin-bottom:5px"><b>${esc(r.member)}</b> (${esc(r.party)}-${esc(r.state)}) · ${esc(String(r.type || '').toUpperCase())} ${usd(r.amount_low)}–${usd(r.amount_high)} <span class="mu2">(${esc(r.trade_date)})</span></div>`).join('')}</div>`);
    }
    side.innerHTML = blocks.join('') || '<div class="mu2">No additional Smart Money filings found for this ticker.</div>';
  }

  function paintModal() {
    const bg = document.getElementById('sm3ModalBg');
    if (!bg) return;
    if (!S.modalSym) { bg.hidden = true; return; }
    bg.hidden = false;
    const sym = S.modalSym, mr = S.mrBy.get(sym);
    const meta = document.getElementById('sm3ModMeta');
    if (meta) {
      meta.innerHTML = mr ? `${px(mr.c)} · 1d <b class="${ud(mr.d1)}">${sg(mr.d1, 1)}</b> · 5d <b class="${ud(mr.d5)}">${sg(mr.d5, 1)}</b> · 8EMA × ATR <b class="ema-c">${sg(mr.x, 2, '×')}</b>` : '';
    }
    paintModalSide();
    paintModalChart();
  }

  async function loadAll() {
    S.loading = true;
    paint();
    try {
      const [smRes, mrRes] = await Promise.all([
        fetch('./data/smartmoney.json', { cache: 'no-store' }),
        fetch('./data/mrmap.json', { cache: 'no-store' }),
      ]);
      S.data = smRes.ok ? await smRes.json() : null;
      const mr = mrRes.ok ? await mrRes.json() : null;
      if (mr?.cols && mr?.rows) {
        const cols = mr.cols, bk = mr.buckets || ['MICRO', 'SMALL', 'MID', 'LARGE'];
        for (const r of mr.rows) {
          const o = {};
          cols.forEach((c, i) => { o[c] = r[i]; });
          o.bkt = bk[o.bkt] ?? String(o.bkt);
          S.mrBy.set(String(o.t).toUpperCase(), o);
        }
      }
    } catch { S.data = null; }
    finally { S.loading = false; paint(); }
  }

  function mount() {
    if (S.mounted) return;
    const root = document.getElementById('sm2Root');
    if (!root) return;
    S.mounted = true;
    if (!document.getElementById('smartmoney-v3-css')) {
      const st = document.createElement('style');
      st.id = 'smartmoney-v3-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    root.addEventListener('click', (e) => {
      const vBtn = e.target.closest('[data-sm3-view]');
      if (vBtn) { S.view = vBtn.dataset.sm3View; paint(); return; }
      const bBtn = e.target.closest('[data-sm3-book]');
      if (bBtn) { S.book = bBtn.dataset.sm3Book; paint(); return; }
      const sBtn = e.target.closest('[data-sm3-str]');
      if (sBtn) { S.stretch = sBtn.dataset.sm3Str; paint(); return; }
      const symEl = e.target.closest('[data-sm3-sym]');
      if (symEl) { S.modalSym = symEl.dataset.sm3Sym; paintModal(); return; }
      const tfBtn = e.target.closest('[data-sm3-tf]');
      if (tfBtn) { S.modalTf = tfBtn.dataset.sm3Tf; paintModalChart(); return; }
      if (e.target.id === 'sm3ModClose' || e.target.id === 'sm3ModalBg') { S.modalSym = null; paintModal(); return; }
      if (e.target.id === 'sm3ModWatch' && S.modalSym) {
        const sym = S.modalSym; S.modalSym = null; paintModal();
        const btn = document.querySelector('.view-tab[data-view="today"]');
        if (btn) btn.click();
        setTimeout(() => { if (typeof window.radarSelectWatchlistTicker === 'function') window.radarSelectWatchlistTicker(sym); }, 80);
      }
    });

    root.addEventListener('input', (e) => {
      if (e.target.id === 'sm3Search') {
        const pos = e.target.selectionStart;
        S.search = e.target.value;
        paint();
        const el = document.getElementById('sm3Search');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch {} }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.modalSym) { S.modalSym = null; paintModal(); }
    });

    const panel = document.getElementById('view-smartmoney');
    const maybeLoad = () => {
      if (panel && !panel.hidden && !S.data && !S.loading) loadAll();
    };
    const obs = new MutationObserver(maybeLoad);
    if (panel) obs.observe(panel, { attributes: true, attributeFilter: ['hidden', 'class'] });
    maybeLoad();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}
