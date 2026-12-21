// gamma-tab.mjs: Gamma V3 — Dealer Positioning, Gamma Flip, Call/Put Walls & Volatility Pinning (Dec 20, 2026)
// Flat muted charcoal skin matching Watchlist V3, Breadth V3 & Social V1.
// Reads ./data/gamma.json (111 names + SPX GEX/DIX 60d regime). Click any ticker for pop-up TradingView chart + Shift ruler.
import { attachChart, normalizeBars } from './chart-core.mjs?v=V2.28.2';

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
  const a = Math.abs(v), s = v < 0 ? MINUS : v > 0 ? '+' : '';
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3)}K`;
  return `${s}$${Math.round(a)}`;
};
const usdAbs = (v) => {
  v = fin(v);
  if (v == null) return 'n/a';
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${Math.round(a / 1e3)}K`;
  return `$${Math.round(a)}`;
};
const mtClock = (iso) => {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return iso || '';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms)) + ' MT';
};

const CSS = `
#view-gamma {
  --ema-gold: #c98c32;
  --ema-border: #9e6c24;
  --bb-purple: #711e7f;
  --bb-purple-hi: #9d46ad;
  background: #0b0d10;
  color: #e6e8ec;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  -webkit-font-smoothing: antialiased;
}
#view-gamma #r2Gamma, #view-gamma .sk-secbar { display: none !important; }
#view-gamma * { box-sizing: border-box; }
#view-gamma .tabular { font-variant-numeric: tabular-nums; }
#view-gamma .pos { color: #5ea87e !important; }
#view-gamma .neg { color: #c46b72 !important; }
#view-gamma .warn { color: #c9b56c !important; }
#view-gamma .ema-c { color: var(--ema-gold) !important; }
#view-gamma .bb-c { color: var(--bb-purple-hi) !important; }
#view-gamma .mu { color: #9aa1a9; }
#view-gamma .mu2 { color: #8d949e; }

#view-gamma .gm-shell { width: 100%; padding: 8px 10px 20px; display: flex; flex-direction: column; gap: 9px; }
#view-gamma .gm-panel { background: #101318; border: 1px solid #242933; border-radius: 6px; padding: 10px 12px; }
#view-gamma .gm-sub { background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 10px; }
#view-gamma .gm-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
#view-gamma .gm-hd .tt { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #e6e8ec; }
#view-gamma .gm-hd .sr { font-size: 11px; color: #8d949e; }

#view-gamma .gm-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 8px 12px; }
#view-gamma .gm-kpis { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; font-size: 12px; }
#view-gamma .gm-kpi { display: flex; align-items: baseline; gap: 5px; }
#view-gamma .gm-kpi .lb { font-size: 10.5px; color: #8d949e; text-transform: uppercase; }
#view-gamma .gm-kpi .vl { font-weight: 700; color: #fff; }
#view-gamma .gm-in {
  background: #15181e; border: 1px solid #2c313a; color: #fff; border-radius: 4px;
  padding: 4px 9px; font-size: 12px; outline: none; width: 135px; text-transform: uppercase;
}
#view-gamma .gm-in:focus { border-color: var(--ema-gold); }
#view-gamma .gm-chip {
  all: unset; cursor: pointer; background: #15181e; border: 1px solid #2c313a; color: #cfd3d8;
  border-radius: 4px; padding: 3px 8px; font-size: 11px; font-weight: 500; white-space: nowrap;
}
#view-gamma .gm-chip:hover { border-color: #4b525e; color: #fff; }
#view-gamma .gm-chip.on { background: #232830; border-color: var(--ema-gold); color: #fff; font-weight: 600; }

#view-gamma .gm-idx-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
@media (max-width: 980px) { #view-gamma .gm-idx-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 560px) { #view-gamma .gm-idx-grid { grid-template-columns: 1fr; } }
#view-gamma .gm-lvl-strip { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; font-size: 11px; }
#view-gamma .gm-lvl-pill { display: inline-flex; align-items: center; gap: 5px; background: #14171c; border: 1px solid #262c37; border-radius: 4px; padding: 3px 7px; color: #cfd3d8; }
#view-gamma .gm-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
#view-gamma .gm-idx-card {
  background: #14171c; border: 1px solid #22262f; border-radius: 5px; padding: 8px 10px;
  cursor: pointer; transition: border-color 110ms, background 110ms;
}
#view-gamma .gm-idx-card:hover { border-color: #3f4654; background: #171b22; }
#view-gamma .gm-idx-card.sel { border-color: var(--ema-gold); background: #1a1d24; }
#view-gamma .gm-idx-card.neg-gex { border-left: 2px solid #c46b72; }
#view-gamma .gm-idx-card.pos-gex { border-left: 2px solid #5ea87e; }

#view-gamma .gm-main { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(340px, 0.95fr); gap: 9px; align-items: start; }
#view-gamma .gm-tbl-wrap { overflow: auto; max-height: 620px; border: 1px solid #20252f; border-radius: 4px; }
#view-gamma table.gm-tbl { width: 100%; border-collapse: collapse; font-size: 11.5px; }
#view-gamma table.gm-tbl thead th {
  position: sticky; top: 0; z-index: 2; background: #151920; color: #9aa1a9;
  font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em;
  padding: 6px 7px; border-bottom: 1px solid #272d38; text-align: right; cursor: pointer; white-space: nowrap;
}
#view-gamma table.gm-tbl thead th:first-child { text-align: left; }
#view-gamma table.gm-tbl thead th:hover { color: #fff; }
#view-gamma table.gm-tbl tbody tr { border-bottom: 1px solid #1b2029; cursor: pointer; }
#view-gamma table.gm-tbl tbody tr:hover { background: #171b22; }
#view-gamma table.gm-tbl tbody tr.sel { background: #1d222c; }
#view-gamma table.gm-tbl tbody td { padding: 5px 7px; text-align: right; white-space: nowrap; }
#view-gamma table.gm-tbl tbody td:first-child { text-align: left; }

#view-gamma .gm-tag {
  display: inline-block; font-size: 9.5px; font-weight: 700; padding: 1px 4px; border-radius: 3px;
  border: 1px solid #2e343e; background: #1b1f26; color: #aeb5bf; margin-left: 4px; vertical-align: middle;
}
#view-gamma .gm-tag.sc { border-color: rgba(201,140,50,0.45); color: #d89b44; }
#view-gamma .gm-tag.idx { border-color: rgba(113,30,127,0.55); color: #b566c4; }
#view-gamma .gm-tag.warn { border-color: #6b5a28; color: #d6c072; }

#view-gamma .gm-kv-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-top: 8px; }
#view-gamma .gm-kv { background: #14171c; border: 1px solid #22262f; border-radius: 4px; padding: 6px 8px; }
#view-gamma .gm-kv .k { font-size: 10px; color: #8d949e; text-transform: uppercase; }
#view-gamma .gm-kv .v { font-size: 13px; font-weight: 700; color: #fff; margin-top: 2px; }

#view-gamma .gm-sparks { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }

/* Chart Modal */
#view-gamma .gm-modal-bg {
  position: fixed; inset: 0; background: rgba(5, 7, 10, 0.8); z-index: 9998;
  display: flex; align-items: center; justify-content: center; padding: 14px;
}
#view-gamma .gm-modal-bg[hidden] { display: none !important; }
#view-gamma .gm-modal {
  width: min(1100px, 96vw); height: min(720px, 90vh); background: #101318;
  border: 1px solid #2d3340; border-radius: 8px; display: flex; flex-direction: column; overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
}
#view-gamma .gm-mhead {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 9px 14px; border-bottom: 1px solid #232833; background: #13171d;
}
#view-gamma .gm-mchart { flex: 1; min-height: 0; background: #000; position: relative; }

@media (max-width: 1080px) {
  #view-gamma .gm-main, #view-gamma .gm-sparks { grid-template-columns: 1fr; }
}
`;

if (hasDom) {
  const S = {
    mounted: false,
    loading: false,
    data: null,
    filter: 'ALL',
    search: '',
    sortCol: 'gex_per_dv20_pct',
    sortDir: -1,
    sel: 'SPY',
    modalSym: null,
    modalTf: 'D',
  };

  function capTag(r) {
    if (r.kind === 'index') return 'IDX';
    const b = String(r.bkt || '').toUpperCase();
    if (b === 'MICRO' || b === 'SMALL' || (fin(r.cap) != null && r.cap < 2e9)) return 'SC';
    if (b === 'MID' || (fin(r.cap) != null && r.cap < 10e9)) return 'MC';
    return 'LC';
  }

  function filteredRows() {
    const all = S.data?.tickers || [];
    const q = S.search.trim().toUpperCase();
    let list = all.filter((r) => {
      if (q && !String(r.t).toUpperCase().includes(q) && !String(r.name || '').toUpperCase().includes(q)) return false;
      const tag = capTag(r);
      if (S.filter === 'NEG') return fin(r.net_gex) != null && r.net_gex < 0;
      if (S.filter === 'POS') return fin(r.net_gex) != null && r.net_gex > 0;
      if (S.filter === 'FLIP') return fin(r.flip_dist_pct) != null && Math.abs(r.flip_dist_pct) <= 1.5;
      if (S.filter === 'STRETCH') return fin(r.stretch_x) != null && Math.abs(r.stretch_x) >= 1.5;
      if (S.filter === 'IDX') return tag === 'IDX';
      if (S.filter === 'SC') return tag === 'SC';
      if (S.filter === 'ML') return tag === 'MC' || tag === 'LC';
      return true;
    });
    const col = S.sortCol, dir = S.sortDir;
    list.sort((a, b) => {
      if (col === 't') return dir * String(a.t).localeCompare(String(b.t));
      const av = fin(a[col]), bv = fin(b[col]);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const mag = (col === 'gex_per_dv20_pct' || col === 'stretch_x') ? Math.abs(av) - Math.abs(bv) : av - bv;
      return dir * mag;
    });
    return list;
  }

  function renderProfileSvg(r) {
    const prof = Array.isArray(r?.gex_profile) ? r.gex_profile : [];
    if (!prof.length) return `<div class="mu2" style="padding:18px;text-align:center">No strike-level gamma curve available for ${esc(r?.t || '')}.</div>`;
    const W = 460, H = 228, PL = 50, PR = 14, PT = 28, PB = 26;
    const xs = prof.map((p) => Number(p[0])), ys = prof.map((p) => Number(p[1]));
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const maxAbsY = Math.max(1, ...ys.map((y) => Math.abs(y)));
    const sx = (x) => PL + ((x - minX) / Math.max(0.0001, maxX - minX)) * (W - PL - PR);
    const midY = PT + (H - PT - PB) / 2;
    const halfH = (H - PT - PB) / 2 - 8;
    const sy = (y) => midY - (y / maxAbsY) * halfH;

    const bw = Math.max(4, Math.min(18, ((W - PL - PR) / Math.max(1, prof.length)) * 0.68));
    const bars = prof.map(([strike, gex]) => {
      const x = sx(strike) - bw / 2;
      const y = gex >= 0 ? sy(gex) : midY;
      const h = Math.max(1.5, Math.abs(sy(gex) - midY));
      const fill = gex >= 0 ? 'rgba(94,168,126,0.72)' : 'rgba(196,107,114,0.76)';
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" rx="1.5"><title>Strike $${strike.toFixed(2)}: ${usd(gex)} GEX</title></rect>`;
    }).join('');

    // Build clean non-overlapping top badges + crisp vertical level lines (Spot solid white, Flip dashed gold, Walls soft dashed)
    const rawMarkers = [
      { val: fin(r.put_wall), color: '#c46b72', lbl: 'PUT', dash: '2,3', w: 1.2 },
      { val: fin(r.flip), color: '#c98c32', lbl: 'FLIP', dash: '4,2', w: 1.4 },
      { val: fin(r.spot), color: '#ffffff', lbl: 'SPOT', dash: '', w: 1.8 },
      { val: fin(r.call_wall), color: '#5ea87e', lbl: 'CALL', dash: '2,3', w: 1.2 },
    ].filter((m) => m.val != null && m.val >= minX && m.val <= maxX)
      .map((m) => ({ ...m, x: sx(m.val), lx: sx(m.val) }))
      .sort((a, b) => a.x - b.x);

    // Push badge centers apart horizontally so SPOT & FLIP never collide even when 0.2% apart
    const MIN_GAP = 42;
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 1; i < rawMarkers.length; i++) {
        const gap = rawMarkers[i].lx - rawMarkers[i - 1].lx;
        if (gap < MIN_GAP) {
          const shift = (MIN_GAP - gap) / 2;
          rawMarkers[i - 1].lx -= shift;
          rawMarkers[i].lx += shift;
        }
      }
      for (const m of rawMarkers) {
        m.lx = Math.max(PL + 20, Math.min(W - PR - 20, m.lx));
      }
    }

    const linesSvg = rawMarkers.map((m) =>
      `<line x1="${m.x.toFixed(1)}" y1="${PT}" x2="${m.x.toFixed(1)}" y2="${H - PB}" stroke="${m.color}" stroke-width="${m.w}" ${m.dash ? `stroke-dasharray="${m.dash}"` : ''} opacity="${m.lbl === 'SPOT' ? '0.95' : '0.75'}"/>`
      + (Math.abs(m.lx - m.x) > 3 ? `<line x1="${m.x.toFixed(1)}" y1="${PT}" x2="${m.lx.toFixed(1)}" y2="${PT - 6}" stroke="${m.color}" stroke-width="0.9" opacity="0.65"/>` : '')
      + `<rect x="${(m.lx - 18).toFixed(1)}" y="5" width="36" height="16" rx="3" fill="#0b0d10" stroke="${m.color}" stroke-width="1"/>`
      + `<text x="${m.lx.toFixed(1)}" y="16" fill="${m.color}" font-size="9" font-weight="700" text-anchor="middle">${m.lbl}</text>`
    ).join('');

    const legendStrip = `<div class="gm-lvl-strip tabular">
      <span class="gm-lvl-pill"><span class="gm-dot" style="background:#fff"></span>Spot <b style="color:#fff">${px(r.spot)}</b></span>
      <span class="gm-lvl-pill"><span class="gm-dot" style="background:#c98c32"></span>Flip <b class="ema-c">${px(r.flip)}</b>${r.flip_dist_pct != null ? ` <span class="mu2">(${sg(r.flip_dist_pct, 1)})</span>` : ''}</span>
      <span class="gm-lvl-pill"><span class="gm-dot" style="background:#5ea87e"></span>Call Wall <b class="pos">${px(r.call_wall)}</b></span>
      <span class="gm-lvl-pill"><span class="gm-dot" style="background:#c46b72"></span>Put Wall <b class="neg">${px(r.put_wall)}</b></span>
    </div>`;

    const midX = (minX + maxX) / 2;
    return `${legendStrip}<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:#0d1015;border:1px solid #20252f;border-radius:5px">
      <line x1="${PL}" y1="${PT + 8}" x2="${W - PR}" y2="${PT + 8}" stroke="#191e27" stroke-width="1"/>
      <line x1="${PL}" y1="${H - PB - 8}" x2="${W - PR}" y2="${H - PB - 8}" stroke="#191e27" stroke-width="1"/>
      <line x1="${PL}" y1="${midY.toFixed(1)}" x2="${W - PR}" y2="${midY.toFixed(1)}" stroke="#333a47" stroke-width="1"/>
      ${bars}
      ${linesSvg}
      <text x="${PL - 6}" y="${PT + 11}" fill="#8d949e" font-size="9" text-anchor="end">${usd(maxAbsY)}</text>
      <text x="${PL - 6}" y="${midY + 3}" fill="#8d949e" font-size="9" text-anchor="end">$0</text>
      <text x="${PL - 6}" y="${H - PB - 4}" fill="#8d949e" font-size="9" text-anchor="end">${usd(-maxAbsY)}</text>
      <text x="${PL}" y="${H - 8}" fill="#8d949e" font-size="9">$${minX.toFixed(minX < 10 ? 2 : 0)}</text>
      <text x="${((PL + W - PR) / 2).toFixed(1)}" y="${H - 8}" fill="#8d949e" font-size="9" text-anchor="middle">$${midX.toFixed(midX < 10 ? 2 : 0)}</text>
      <text x="${W - PR}" y="${H - 8}" fill="#8d949e" font-size="9" text-anchor="end">$${maxX.toFixed(maxX < 10 ? 2 : 0)}</text>
    </svg>`;
  }

  function renderHistSpark(hist, idx, title, fmtVal, colorPos, colorNeg) {
    if (!Array.isArray(hist) || hist.length < 3) return '';
    const W = 520, H = 110, PL = 52, PR = 12, PT = 14, PB = 20;
    const vals = hist.map((h) => Number(h[idx]));
    const minV = Math.min(...vals), maxV = Math.max(...vals);
    const span = Math.max(0.0001, maxV - minV);
    const sx = (i) => PL + (i / (hist.length - 1)) * (W - PL - PR);
    const sy = (v) => PT + (1 - (v - minV) / span) * (H - PT - PB);
    const pts = vals.map((v, i) => `${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');
    const last = vals.at(-1), firstDate = hist[0][0], lastDate = hist.at(-1)[0];
    const zeroLine = minV < 0 && maxV > 0 ? `<line x1="${PL}" y1="${sy(0).toFixed(1)}" x2="${W - PR}" y2="${sy(0).toFixed(1)}" stroke="#353c4a" stroke-dasharray="3,3"/>` : '';
    const stroke = idx === 1 ? (last >= 0 ? colorPos : colorNeg) : '#9d46ad';
    return `<div class="gm-sub">
      <div class="gm-hd" style="margin-bottom:4px">
        <span class="tt">${title}</span>
        <span class="sr tabular">Latest (${esc(lastDate)}): <b style="color:#fff">${fmtVal(last)}</b></span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
        ${zeroLine}
        <polyline fill="none" stroke="${stroke}" stroke-width="1.8" points="${pts}"/>
        <circle cx="${sx(vals.length - 1).toFixed(1)}" cy="${sy(last).toFixed(1)}" r="3" fill="${stroke}"/>
        <text x="${PL - 5}" y="${PT + 6}" fill="#8d949e" font-size="9" text-anchor="end">${fmtVal(maxV)}</text>
        <text x="${PL - 5}" y="${H - PB}" fill="#8d949e" font-size="9" text-anchor="end">${fmtVal(minV)}</text>
        <text x="${PL}" y="${H - 5}" fill="#8d949e" font-size="9">${esc(firstDate)}</text>
        <text x="${W - PR}" y="${H - 5}" fill="#8d949e" font-size="9" text-anchor="end">${esc(lastDate)}</text>
      </svg>
    </div>`;
  }

  function paint() {
    const root = document.getElementById('gammaRoot');
    if (!root) return;
    if (S.loading && !S.data) {
      root.innerHTML = `<div class="gm-shell"><div class="gm-panel mu">Loading dealer gamma &amp; options positioning…</div></div>`;
      return;
    }
    if (!S.data) {
      root.innerHTML = `<div class="gm-shell"><div class="gm-panel neg">Gamma snapshot unavailable.</div></div>`;
      return;
    }

    const ir = S.data.index_regime || {};
    const all = S.data.tickers || [];
    const posCnt = all.filter((r) => fin(r.net_gex) > 0).length;
    const negCnt = all.filter((r) => fin(r.net_gex) < 0).length;
    const idxs = all.filter((r) => r.kind === 'index');
    const list = filteredRows();
    const selRow = all.find((r) => r.t === S.sel) || list[0] || all[0] || null;
    if (selRow && S.sel !== selRow.t) S.sel = selRow.t;

    const gexRegime = fin(ir.gex_usd) == null ? '—' : ir.gex_usd >= 0 ? 'POSITIVE GEX · Dealers Dampen Moves' : 'NEGATIVE GEX · Dealers Amplify Moves';
    const gexCls = fin(ir.gex_usd) >= 0 ? 'pos' : 'neg';

    const flts = [
      ['ALL', `All (${all.length})`],
      ['NEG', `Neg GEX · Amplify (${negCnt})`],
      ['POS', `Pos GEX · Pin (${posCnt})`],
      ['FLIP', 'Near Flip (±1.5%)'],
      ['STRETCH', 'Stretched (|8E×ATR| ≥ 1.5)'],
      ['IDX', `Indexes (${idxs.length})`],
      ['SC', 'Small Cap'],
      ['ML', 'Mid / Large'],
    ];

    const th = (col, label) => `<th data-gm-sort="${col}">${label}${S.sortCol === col ? (S.sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`;

    root.innerHTML = `<div class="gm-shell">
      <div class="gm-panel gm-bar">
        <div class="gm-kpis tabular">
          <div class="gm-kpi"><span class="lb">SPX</span><span class="vl">${px(ir.spx)}</span></div>
          <div class="gm-kpi"><span class="lb">SPX GEX</span><span class="vl ${gexCls}">${usd(ir.gex_usd)}</span><span class="mu2">(${ir.gex_pctl2y != null ? ir.gex_pctl2y.toFixed(0) + 'th 2y' : 'n/a'})</span></div>
          <div class="gm-kpi"><span class="lb">DIX</span><span class="vl bb-c">${ir.dix_pct != null ? ir.dix_pct.toFixed(1) + '%' : 'n/a'}</span><span class="mu2">(${ir.dix_pctl2y != null ? ir.dix_pctl2y.toFixed(0) + 'th 2y' : 'n/a'})</span></div>
          <div class="gm-kpi"><span class="lb">Regime</span><span class="vl ${gexCls}" style="font-size:11.5px">${gexRegime}</span></div>
          <div class="gm-kpi"><span class="lb">Pos / Neg</span><span class="vl"><span class="pos">${posCnt}</span> / <span class="neg">${negCnt}</span></span></div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="mu2" style="font-size:11px">Levels for <b style="color:#cfd3d8">${esc(S.data.levels_for_session || '')}</b> · Built ${esc(mtClock(S.data.built_at))}</span>
          <input type="text" class="gm-in" id="gmSearch" placeholder="Filter ticker…" value="${esc(S.search)}" autocomplete="off">
        </div>
      </div>

      <div class="gm-panel">
        <div class="gm-hd">
          <span class="tt">01 · Index &amp; Major ETF Dealer Map</span>
          <span class="sr">Click card to inspect strike gamma profile · Double-click for TradingView chart</span>
        </div>
        <div class="gm-idx-grid tabular">
          ${idxs.map((r) => {
            const gCls = fin(r.net_gex) >= 0 ? 'pos-gex' : 'neg-gex';
            return `<div class="gm-idx-card ${gCls} ${S.sel === r.t ? 'sel' : ''}" data-gm-sel="${esc(r.t)}">
              <div style="display:flex;justify-content:space-between;align-items:baseline">
                <div><b style="color:#fff;font-size:14px">${esc(r.t)}</b> <span class="mu2" style="font-size:11px">${px(r.spot)}</span></div>
                <b class="ema-c" style="font-size:12px">${sg(r.stretch_x, 2, '×')}</b>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-top:4px">
                <span class="mu">Net GEX <b class="${ud(r.net_gex)}">${usd(r.net_gex)}</b></span>
                <span class="mu">Flip <b class="warn">${px(r.flip)}</b> (${sg(r.flip_dist_pct, 1)})</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11px;margin-top:3px;color:#9aa1a9">
                <span>Call <b class="pos">${px(r.call_wall)}</b></span>
                <span>Put <b class="neg">${px(r.put_wall)}</b></span>
                <span>1d IM <b class="bb-c">±${r.imove_1d_pct != null ? r.imove_1d_pct.toFixed(1) + '%' : 'n/a'}</b></span>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="gm-main">
        <div class="gm-panel">
          <div class="gm-hd">
            <span class="tt">02 · All Dealer Gamma Names (${list.length} shown)</span>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              ${flts.map(([id, lbl]) => `<button type="button" class="gm-chip ${S.filter === id ? 'on' : ''}" data-gm-flt="${id}">${lbl}</button>`).join('')}
            </div>
          </div>
          <div class="gm-tbl-wrap">
            <table class="gm-tbl tabular">
              <thead><tr>
                ${th('t', 'Ticker')}
                ${th('spot', 'Spot')}
                ${th('stretch_x', '8EMA × ATR')}
                ${th('net_gex', 'Net GEX')}
                ${th('gex_per_dv20_pct', 'GEX / $Vol')}
                ${th('flip_dist_pct', 'vs Flip')}
                ${th('call_wall', 'Call Wall')}
                ${th('put_wall', 'Put Wall')}
                ${th('imove_1d_pct', '1d IM')}
                ${th('stretch_vs_imove_x', 'Str / IM')}
                <th>Chart</th>
              </tr></thead>
              <tbody>
                ${list.map((r) => {
                  const tag = capTag(r);
                  const tagCls = tag === 'SC' ? 'sc' : tag === 'IDX' ? 'idx' : '';
                  return `<tr class="${S.sel === r.t ? 'sel' : ''}" data-gm-sel="${esc(r.t)}">
                    <td><b style="color:#fff">${esc(r.t)}</b><span class="gm-tag ${tagCls}">${tag}</span>${r.greeks_ok === false ? '<span class="gm-tag warn" title="' + esc(r.quality_note || 'Greeks quality caution') + '">⚠</span>' : ''}</td>
                    <td>${px(r.spot)}</td>
                    <td class="ema-c"><b>${sg(r.stretch_x, 2, '×')}</b></td>
                    <td class="${ud(r.net_gex)}"><b>${usd(r.net_gex)}</b></td>
                    <td class="${ud(r.gex_per_dv20_pct)}">${r.gex_per_dv20_pct != null ? r.gex_per_dv20_pct.toFixed(2) + '%' : 'n/a'}</td>
                    <td class="${r.flip_dist_pct != null && Math.abs(r.flip_dist_pct) <= 1.5 ? 'warn' : 'mu'}">${r.flip != null ? `${px(r.flip)} (${sg(r.flip_dist_pct, 1)})` : 'n/a'}</td>
                    <td class="pos">${px(r.call_wall)}</td>
                    <td class="neg">${px(r.put_wall)}</td>
                    <td class="bb-c">${r.imove_1d_pct != null ? '±' + r.imove_1d_pct.toFixed(1) + '%' : 'n/a'}</td>
                    <td>${r.stretch_vs_imove_x != null ? r.stretch_vs_imove_x.toFixed(1) + '×' : 'n/a'}</td>
                    <td><button type="button" class="gm-chip" data-gm-chart="${esc(r.t)}">Chart ↗</button></td>
                  </tr>`;
                }).join('') || '<tr><td colspan="11" class="mu2" style="text-align:center;padding:18px">No gamma names match this filter.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="gm-panel">
          ${selRow ? `
            <div class="gm-hd">
              <div>
                <span class="tt" style="font-size:13px;color:#fff">${esc(selRow.t)}</span>
                <span class="mu2" style="font-size:11.5px;margin-left:6px">${esc((selRow.name || '').slice(0, 34))}</span>
              </div>
              <button type="button" class="gm-chip on" data-gm-chart="${esc(selRow.t)}">Open Chart ↗</button>
            </div>
            <div class="mu2" style="font-size:11px;margin-bottom:6px">
              ${fin(selRow.net_gex) >= 0 ? '<span class="pos"><b>Positive Net GEX</b></span> — dealers buy dips / sell rips (mean-reversion pinning).' : '<span class="neg"><b>Negative Net GEX</b></span> — dealers hedge with momentum (moves amplify).'}
              ${selRow.quality_note ? `<div class="warn" style="margin-top:3px">⚠ ${esc(selRow.quality_note)}</div>` : ''}
            </div>
            ${renderProfileSvg(selRow)}
            <div class="gm-kv-grid tabular">
              <div class="gm-kv"><div class="k">Spot / 8EMA × ATR</div><div class="v">${px(selRow.spot)} · <span class="ema-c">${sg(selRow.stretch_x, 2, '×')}</span></div></div>
              <div class="gm-kv"><div class="k">Net GEX / $Vol</div><div class="v ${ud(selRow.net_gex)}">${usd(selRow.net_gex)} <span class="mu2" style="font-size:11px">(${selRow.gex_per_dv20_pct != null ? selRow.gex_per_dv20_pct.toFixed(2) + '%' : 'n/a'})</span></div></div>
              <div class="gm-kv"><div class="k">Call Wall / Put Wall</div><div class="v"><span class="pos">${px(selRow.call_wall)}</span> / <span class="neg">${px(selRow.put_wall)}</span></div></div>
              <div class="gm-kv"><div class="k">Gamma Flip / Magnet</div><div class="v"><span class="warn">${px(selRow.flip)}</span> / ${px(selRow.abs_strike)}</div></div>
              <div class="gm-kv"><div class="k">ATM IV / 1d Implied</div><div class="v bb-c">${selRow.iv_atm_pct != null ? selRow.iv_atm_pct.toFixed(1) + '%' : 'n/a'} · ±${selRow.imove_1d_pct != null ? selRow.imove_1d_pct.toFixed(1) + '%' : 'n/a'}</div></div>
              <div class="gm-kv"><div class="k">Near Exp (${esc(selRow.near_exp || '—')})</div><div class="v">${selRow.near_share_pct != null ? selRow.near_share_pct.toFixed(1) + '% of GEX' : 'n/a'}</div></div>
              <div class="gm-kv"><div class="k">Call GEX / Put GEX</div><div class="v" style="font-size:11.5px"><span class="pos">${usd(selRow.call_gex)}</span> / <span class="neg">${usd(selRow.put_gex)}</span></div></div>
              <div class="gm-kv"><div class="k">Call/Put Vol · Put/Call OI</div><div class="v" style="font-size:12px">${selRow.cp_vol_x != null ? selRow.cp_vol_x.toFixed(2) + '×' : 'n/a'} · ${selRow.pc_oi_x != null ? selRow.pc_oi_x.toFixed(2) + '×' : 'n/a'}</div></div>
            </div>
          ` : '<div class="mu2">Select a ticker to inspect its strike-by-strike dealer gamma profile.</div>'}
        </div>
      </div>

      ${Array.isArray(ir.hist) && ir.hist.length ? `
        <div class="gm-panel">
          <div class="gm-hd">
            <span class="tt">03 · SPX Dealer Gamma &amp; Dark Pool (DIX) 60-Session History</span>
            <span class="sr">Source: SqueezeMetrics DIX/GEX · 2-yr context: GEX ${usdAbs(ir.gex_lo2y)} to ${usdAbs(ir.gex_hi2y)} · DIX ${ir.dix_lo2y?.toFixed(1)}% to ${ir.dix_hi2y?.toFixed(1)}%</span>
          </div>
          <div class="gm-sparks">
            ${renderHistSpark(ir.hist, 1, 'SPX Net GEX ($)', usd, '#5ea87e', '#c46b72')}
            ${renderHistSpark(ir.hist, 2, 'Dark Pool Index (DIX %)', (v) => `${Number(v).toFixed(1)}%`, '#9d46ad', '#9d46ad')}
          </div>
        </div>
      ` : ''}

      <div class="gm-modal-bg" id="gmModalBg" ${S.modalSym ? '' : 'hidden'}>
        <div class="gm-modal">
          <div class="gm-mhead">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <b id="gmModSym" style="font-size:17px;color:#fff">${esc(S.modalSym || '')}</b>
              <span id="gmModMeta" class="mu tabular" style="font-size:12px"></span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
              ${['2M', '10M', '1H', 'D'].map((tf) => `<button type="button" class="gm-chip ${S.modalTf === tf ? 'on' : ''}" data-gm-tf="${tf}">${tf}</button>`).join('')}
              <button type="button" class="gm-chip" id="gmModWatch">Open in Watchlist ↗</button>
              <button type="button" class="gm-chip" id="gmModClose">× Close</button>
            </div>
          </div>
          <div class="gm-mchart" id="gmModChart"></div>
        </div>
      </div>
    </div>`;

    if (S.modalSym) paintModal();
  }

  async function paintModalChart() {
    const host = document.getElementById('gmModChart');
    if (!host || !S.modalSym) return;
    const sym = S.modalSym, tf = S.modalTf;
    document.querySelectorAll('#gmModalBg [data-gm-tf]').forEach((b) => b.classList.toggle('on', b.dataset.gmTf === tf));
    if (typeof window.radarFetchBars !== 'function') {
      host.innerHTML = '<div style="padding:20px;color:#9aa1a9">Chart feed not ready.</div>';
      return;
    }
    host.innerHTML = '<div style="padding:20px;color:#9aa1a9">Loading TradingView chart…</div>';
    try {
      const raw = await window.radarFetchBars(sym, tf);
      if (S.modalSym !== sym || S.modalTf !== tf) return;
      attachChart(host, normalizeBars(raw), { tf, ticker: sym, key: `gm:${sym}`, fills: [], note: '' });
    } catch (e) {
      if (S.modalSym === sym) host.innerHTML = `<div style="padding:20px;color:#c46b72">${esc(e?.message || 'Chart unavailable.')}</div>`;
    }
  }

  function paintModal() {
    const bg = document.getElementById('gmModalBg');
    if (!bg) return;
    if (!S.modalSym) { bg.hidden = true; return; }
    bg.hidden = false;
    const r = (S.data?.tickers || []).find((x) => x.t === S.modalSym);
    const meta = document.getElementById('gmModMeta');
    if (meta && r) {
      meta.innerHTML = `${px(r.spot)} · 8EMA × ATR <b class="ema-c">${sg(r.stretch_x, 2, '×')}</b> · Net GEX <b class="${ud(r.net_gex)}">${usd(r.net_gex)}</b> · Flip <b class="warn">${px(r.flip)}</b> · Call <b class="pos">${px(r.call_wall)}</b> · Put <b class="neg">${px(r.put_wall)}</b>`;
    }
    paintModalChart();
  }

  function openChart(sym) {
    S.modalSym = String(sym || '').trim().toUpperCase();
    if (!S.modalSym) return;
    paintModal();
  }

  async function loadGamma() {
    S.loading = true;
    paint();
    try {
      const r = await fetch('./data/gamma.json', { cache: 'no-store' });
      S.data = r.ok ? await r.json() : null;
    } catch { S.data = null; }
    finally { S.loading = false; paint(); }
  }

  function mount() {
    if (S.mounted) return;
    const root = document.getElementById('gammaRoot');
    if (!root) return;
    S.mounted = true;
    if (!document.getElementById('gamma-v3-css')) {
      const st = document.createElement('style');
      st.id = 'gamma-v3-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    root.addEventListener('click', (e) => {
      const chBtn = e.target.closest('[data-gm-chart]');
      if (chBtn) { e.stopPropagation(); openChart(chBtn.dataset.gmChart); return; }
      const selEl = e.target.closest('[data-gm-sel]');
      if (selEl) { S.sel = selEl.dataset.gmSel; paint(); return; }
      const flt = e.target.closest('[data-gm-flt]');
      if (flt) { S.filter = flt.dataset.gmFlt; paint(); return; }
      const srt = e.target.closest('[data-gm-sort]');
      if (srt) {
        const c = srt.dataset.gmSort;
        if (S.sortCol === c) S.sortDir = -S.sortDir; else { S.sortCol = c; S.sortDir = c === 't' ? 1 : -1; }
        paint(); return;
      }
      const tfBtn = e.target.closest('[data-gm-tf]');
      if (tfBtn) { S.modalTf = tfBtn.dataset.gmTf; paintModalChart(); return; }
      if (e.target.id === 'gmModClose' || e.target.id === 'gmModalBg') { S.modalSym = null; paintModal(); return; }
      if (e.target.id === 'gmModWatch' && S.modalSym) {
        const sym = S.modalSym; S.modalSym = null; paintModal();
        const btn = document.querySelector('.view-tab[data-view="today"]');
        if (btn) btn.click();
        setTimeout(() => { if (typeof window.radarSelectWatchlistTicker === 'function') window.radarSelectWatchlistTicker(sym); }, 80);
      }
    });

    root.addEventListener('dblclick', (e) => {
      const selEl = e.target.closest('[data-gm-sel]');
      if (selEl) openChart(selEl.dataset.gmSel);
    });

    root.addEventListener('input', (e) => {
      if (e.target.id === 'gmSearch') {
        const pos = e.target.selectionStart;
        S.search = e.target.value;
        paint();
        const el = document.getElementById('gmSearch');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch {} }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.modalSym) { S.modalSym = null; paintModal(); }
    });

    const panel = document.getElementById('view-gamma');
    const maybeLoad = () => {
      if (panel && !panel.hidden && !S.data && !S.loading) loadGamma();
    };
    const obs = new MutationObserver(maybeLoad);
    if (panel) obs.observe(panel, { attributes: true, attributeFilter: ['hidden', 'class'] });
    maybeLoad();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}
