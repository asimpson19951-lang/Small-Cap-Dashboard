// social-tab.mjs: Social V1 — Dual-Pane Crowd Euphoria, Panic & Small-Cap Promo Radar (Dec 20, 2026)
// Split right down the middle:
//   LEFT  = Small Cap (SC < $2B) Social, Squeeze, Promo & Panic Radar
//   RIGHT = Mid & Large Cap (ML/LC >= $2B) Crowd Euphoria & Panic Radar
// Live $0/mo feeds via local API (port 8782): Stocktwits Trending + Live Streams + ApeWisdom Reddit 200 + Yahoo Trending 25 + Google News RSS.
// Cross-referenced against mrmap.json (8EMA x ATR, 1d/5d, market cap), watchlist-enrich.json, and sec-filings.json.
import { attachChart, normalizeBars, redraw } from './chart-core.mjs?v=V2.27.1';

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const LOCAL_API_BASE = 'http://127.0.0.1:8782';
const MINUS = '−';

async function fetchDossierApi(action, qs = '') {
  const isLocal = typeof window !== 'undefined' && ['127.0.0.1', 'localhost'].includes(window.location.hostname);
  const sb = typeof window !== 'undefined' && typeof window.radarSupabaseConfig === 'function' ? window.radarSupabaseConfig() : null;
  if (sb?.url && sb?.key) {
    try {
      const r = await fetch(`${sb.url}/functions/v1/desk-dossier?action=${encodeURIComponent(action)}${qs ? '&' + qs : ''}`, {
        cache: 'no-store',
        headers: { apikey: sb.key, Authorization: `Bearer ${sb.key}` },
      });
      if (r.ok) return await r.json();
    } catch {}
  }
  if (isLocal) {
    const path = action === 'social-pulse' ? '/api/social-pulse' : '/api/social-ticker';
    const r = await fetch(`${LOCAL_API_BASE}${path}${qs ? '?' + qs : ''}`, { cache: 'no-store' });
    if (r.ok) return await r.json();
  }
  throw new Error('Social pulse feed unavailable');
}

const fin = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sg = (v, d = 1, u = '%') => { v = fin(v); return v == null ? 'n/a' : `${v > 0.004 ? '+' : v < -0.004 ? MINUS : ''}${Math.abs(v).toFixed(d)}${u}`; };
const ud = (v) => { v = fin(v); return v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? 'pos' : 'neg'; };
const px = (v) => { v = fin(v); return v == null ? 'n/a' : `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`; };
const capf = (m) => { m = fin(m); return m == null ? '' : m >= 1e6 ? `$${(m / 1e6).toFixed(1)}T` : m >= 1000 ? `$${(m / 1000).toFixed(1)}B` : `$${Math.round(m)}M`; };
const numK = (n) => { n = fin(n); return n == null ? 'n/a' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(Math.round(n)); };
const mtClock = (iso) => {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms)) + ' MT';
};

const CSS = `
#view-social {
  --ema-gold: #c98c32;
  --ema-border: #9e6c24;
  --bb-purple: #711e7f;
  --bb-purple-hi: #9d46ad;
  background: #0b0d10;
  color: #e6e8ec;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  -webkit-font-smoothing: antialiased;
}
#view-social * { box-sizing: border-box; }
#view-social .tabular { font-variant-numeric: tabular-nums; }
#view-social .pos { color: #5ea87e !important; }
#view-social .neg { color: #c46b72 !important; }
#view-social .warn { color: #c9b56c !important; }
#view-social .ema-c { color: var(--ema-gold) !important; }
#view-social .bb-c { color: var(--bb-purple-hi) !important; }
#view-social .mu { color: #9aa1a9; }
#view-social .mu2 { color: #8d949e; }

#view-social .soc-shell {
  width: 100%; padding: 8px 10px 18px; display: flex; flex-direction: column; gap: 9px;
}
#view-social .soc-panel { background: #101318; border: 1px solid #242933; border-radius: 6px; padding: 10px 12px; }
#view-social .soc-sub { background: #14171c; border: 1px solid #22262f; border-radius: 4px; padding: 7px 9px; }
#view-social .soc-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
#view-social .soc-hd .tt { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #e6e8ec; }
#view-social .soc-hd .sr { font-size: 11px; color: #8d949e; }

#view-social .soc-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 7px 11px;
}
#view-social .soc-in {
  background: #15181e; border: 1px solid #2c313a; color: #fff; border-radius: 4px;
  padding: 4px 9px; font-size: 12px; outline: none; width: 150px; text-transform: uppercase;
}
#view-social .soc-in:focus { border-color: var(--ema-gold); }
#view-social .soc-chip {
  all: unset; cursor: pointer; background: #15181e; border: 1px solid #2c313a; color: #cfd3d8;
  border-radius: 4px; padding: 3px 8px; font-size: 11.5px; font-weight: 500; white-space: nowrap;
}
#view-social .soc-chip:hover { border-color: #4b525e; color: #fff; }
#view-social .soc-chip.on { background: #232830; border-color: var(--ema-gold); color: #fff; font-weight: 600; }

#view-social .soc-tag {
  display: inline-block; font-size: 9.5px; font-weight: 700; padding: 1px 5px; border-radius: 3px;
  border: 1px solid #2e343e; background: #1b1f26; color: #aeb5bf; vertical-align: middle; margin-left: 4px;
}
#view-social .soc-tag.st { background: rgba(94,168,126,0.12); border-color: rgba(94,168,126,0.38); color: #6eb88d; }
#view-social .soc-tag.rd { background: rgba(201,140,50,0.14); border-color: rgba(201,140,50,0.42); color: #d89b44; }
#view-social .soc-tag.yh { background: rgba(113,30,127,0.18); border-color: rgba(113,30,127,0.52); color: #b566c4; }
#view-social .soc-tag.sec { background: #1d1b15; border-color: #5a4f2a; color: #d6c072; }
#view-social .soc-tag.euph { background: rgba(94,168,126,0.14); border-color: rgba(94,168,126,0.4); color: #5ea87e; }
#view-social .soc-tag.bounce { background: rgba(201,181,108,0.12); border-color: rgba(201,181,108,0.38); color: #c9b56c; }
#view-social .soc-tag.panic { background: rgba(196,107,114,0.14); border-color: rgba(196,107,114,0.42); color: #c46b72; }
#view-social .soc-meters { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
#view-social .soc-track {
  position: relative; height: 10px; border-radius: 5px; margin: 7px 0 5px;
  background: linear-gradient(90deg, #b85660 0%, #7d4c53 24%, #2c313b 50%, #3d6d56 76%, #4da374 100%);
  border: 1px solid #2a303b;
}
#view-social .soc-needle {
  position: absolute; top: -4px; width: 4px; height: 16px; border-radius: 2px;
  background: #ffffff; box-shadow: 0 0 8px rgba(255,255,255,0.65); transform: translateX(-50%);
}
#view-social .soc-scale { display: flex; justify-content: space-between; font-size: 9.5px; color: #8d949e; text-transform: uppercase; letter-spacing: 0.03em; }
@media (max-width: 1050px) { #view-social .soc-meters { grid-template-columns: 1fr; } }
#view-social .soc-tag.panic { background: rgba(196,107,114,0.16); border-color: rgba(196,107,114,0.48); color: #d87a82; }

/* Macro Mania & Panic Strip */
#view-social .soc-macro { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
#view-social .soc-news-item {
  display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
  padding: 4px 0; border-top: 1px solid #1c212a; font-size: 11.5px;
}
#view-social .soc-news-item:first-child { border-top: 0; padding-top: 0; }
#view-social .soc-link { color: #d4dae2; text-decoration: none; }
#view-social .soc-link:hover { color: #fff; text-decoration: underline; }

/* 50/50 Dual-Pane Split (Left = Small Cap | Right = Mid & Large Cap) */
#view-social .soc-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; align-items: start; }
#view-social .soc-list { display: flex; flex-direction: column; gap: 5px; max-height: calc(100vh - 240px); min-height: 420px; overflow: auto; padding-right: 2px; }
#view-social .soc-row {
  background: #13171d; border: 1px solid #20252e; border-radius: 5px; padding: 8px 10px;
  cursor: pointer; transition: border-color 0.12s, background 0.12s;
}
#view-social .soc-row:hover { border-color: #4b525e; background: #171c24; }
#view-social .soc-row.hot { border-left: 2px solid var(--ema-gold); }
#view-social .soc-row.panic-row { border-left: 2px solid #c46b72; }
#view-social .soc-row-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
#view-social .soc-row-mid { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 4px; font-size: 11.5px; color: #9aa1a9; flex-wrap: wrap; }
#view-social .soc-summary { margin-top: 5px; padding-top: 5px; border-top: 1px solid #1d222b; font-size: 11.5px; color: #aeb5bf; line-height: 1.4; }

/* Pop-Up Crowd Sentiment + Chart Modal */
#view-social .soc-mbg {
  position: fixed; inset: 0; z-index: 95; background: rgba(4,6,9,0.8);
  display: flex; align-items: center; justify-content: center; padding: 16px;
}
#view-social .soc-mbg[hidden] { display: none; }
#view-social .soc-modal {
  width: min(1240px, 97vw); height: min(760px, 90vh); display: flex; flex-direction: column;
  background: #0f1217; border: 1px solid #343c48; border-radius: 8px;
  box-shadow: 0 24px 64px rgba(0,0,0,0.85); overflow: hidden;
}
#view-social .soc-mhd {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 10px 14px; background: #141820; border-bottom: 1px solid #242a34; flex: 0 0 auto;
}
#view-social .soc-mbody {
  display: grid; grid-template-columns: minmax(0, 1.35fr) 410px; flex: 1 1 0; min-height: 0; overflow: hidden;
}
#view-social .soc-mchart { position: relative; background: #000; min-height: 300px; border-right: 1px solid #222731; }
#view-social .soc-mchart .chart-line-sma200 { display: none; }
#view-social .soc-mside { overflow: auto; padding: 12px 13px; display: flex; flex-direction: column; gap: 10px; font-size: 12px; }
#view-social .soc-meter { height: 8px; border-radius: 4px; background: #242933; overflow: hidden; display: flex; margin: 5px 0; }
#view-social .soc-meter-b { background: #5ea87e; }
#view-social .soc-meter-r { background: #c46b72; }
#view-social .soc-flag { padding: 6px 9px; border-radius: 4px; font-size: 11.5px; margin-bottom: 4px; }
#view-social .soc-flag.high { background: rgba(196,107,114,0.16); border: 1px solid rgba(196,107,114,0.48); color: #e29197; }
#view-social .soc-flag.warn { background: rgba(201,181,108,0.12); border: 1px solid rgba(201,181,108,0.42); color: #d9c578; }
#view-social .soc-flag.info { background: rgba(140,162,190,0.12); border: 1px solid rgba(140,162,190,0.34); color: #a7b8cc; }
#view-social .soc-post { padding: 7px 8px; background: #14171c; border: 1px solid #20252e; border-radius: 4px; margin-bottom: 5px; }
#view-social .soc-post-hd { display: flex; justify-content: space-between; font-size: 10.5px; color: #8d949e; margin-bottom: 3px; }
#view-social .soc-post-bd { font-size: 11.5px; color: #d5dbe2; line-height: 1.4; word-break: break-word; }

@media (max-width: 1120px) {
  #view-social .soc-split, #view-social .soc-macro, #view-social .soc-mbody { grid-template-columns: 1fr; }
  #view-social .soc-list { max-height: none; }
}
`;

if (hasDom) {
  const S = {
    mounted: false,
    loading: false,
    pulse: null,
    mrBy: new Map(),
    enrichBy: new Map(),
    secBy: new Map(),
    scFilter: 'ALL',
    mlFilter: 'ALL',
    modalSym: null,
    modalTf: 'D',
    tickerCache: new Map(),
    tickerPending: new Set(),
  };

  async function loadContextFeeds() {
    const get = (p) => fetch(p, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [mr, enrich, sec] = await Promise.all([
      get('./data/mrmap.json'),
      get('./data/watchlist-enrich.json'),
      get('./data/sec-filings.json'),
    ]);
    if (mr?.cols && mr?.rows) {
      const cols = mr.cols, bk = mr.buckets || ['MICRO', 'SMALL', 'MID', 'LARGE'];
      for (const r of mr.rows) {
        const o = {};
        cols.forEach((c, i) => { o[c] = r[i]; });
        o.bkt = bk[o.bkt] ?? String(o.bkt);
        S.mrBy.set(String(o.t).toUpperCase(), o);
      }
    }
    for (const r of enrich?.rows || []) {
      if (r?.t) S.enrichBy.set(String(r.t).toUpperCase(), r);
    }
    for (const r of sec?.rows || []) {
      const t = String(r?.ticker || '').toUpperCase();
      if (!t) continue;
      if (!S.secBy.has(t)) S.secBy.set(t, []);
      S.secBy.get(t).push(r);
    }
  }

  async function loadPulse(force = false) {
    S.loading = true;
    paint();
    try {
      if (!S.mrBy.size) await loadContextFeeds();
      S.pulse = await fetchDossierApi('social-pulse', force ? 'force=1' : '');
    } catch (e) {
      S.pulse = { error: String(e?.message || 'Social pulse feed unavailable') };
    } finally {
      S.loading = false;
      paint();
    }
  }

  const ETF_TICKERS = new Set([
    'SPY', 'QQQ', 'IWM', 'DIA', 'VOO', 'VTI', 'VT', 'VXUS', 'VTV', 'VUG', 'VIG', 'VYM', 'SCHD', 'SCHG', 'SGOV', 'BIL', 'SHV', 'SHY', 'IEF', 'TLT', 'BND', 'AGG', 'HYG', 'LQD',
    'SLV', 'GLD', 'IAU', 'GDX', 'GDXJ', 'SIL', 'USO', 'UNG', 'BOIL', 'KOLD', 'URA', 'URNM', 'COPX', 'DBA',
    'SOXL', 'SOXS', 'TQQQ', 'SQQQ', 'UPRO', 'SPXU', 'SPXL', 'TNA', 'TZA', 'LABU', 'LABD', 'UVXY', 'VXX', 'SVXY', 'VIXY', 'TSLL', 'NVDL', 'MSTU', 'MSTX', 'CONL', 'MSTY', 'ULTY', 'NVDY', 'CONY',
    'IBIT', 'FBTC', 'BITO', 'ETHA', 'GBTC', 'ARKK', 'ARKG', 'ARKW', 'JEPI', 'JEPQ', 'AVUV', 'AVDV', 'EEM', 'EFA', 'FXI', 'KWEB', 'ASHR', 'EWZ', 'EWJ', 'INDA',
    'XLF', 'XLE', 'XLK', 'XLV', 'XLI', 'XLP', 'XLY', 'XLU', 'XLB', 'XLRE', 'XLC', 'SMH', 'SOXX', 'XBI', 'KRE', 'IGV', 'ITA', 'OIH', 'XOP', 'XHB', 'ITB', 'TAN', 'FFR', 'VPN', 'VRP',
  ]);
  const ETF_NAME_RE = /\b(ETF|Trust|Fund|Funds|iShares|Vanguard|ProShares|Direxion|Invesco|Schwab Strategic|First Trust|Global X|SPDR|Commodity|Treasury|Bond|Dividend|Index|YieldMax|GraniteShares|Defiance|Roundhill|REX Shares|2x Long|2x Short|3x Bull|3x Bear|UltraPro|Exchange-Traded)\b/i;
  const LARGE_NON_R3000 = new Set([
    'BABA', 'TSM', 'ASML', 'NVO', 'TM', 'SONY', 'SAP', 'SHEL', 'TTE', 'BP', 'HSBC', 'UBS', 'RY', 'TD', 'BMO', 'BNS', 'BHP', 'RIO', 'VALE',
    'PDD', 'JD', 'BIDU', 'NTES', 'TCEHY', 'BYDDY', 'NIO', 'XPEV', 'LI', 'SE', 'GRAB', 'NU', 'MELI', 'SHOP', 'SPOT', 'ARM', 'AZN', 'SNY', 'GSK', 'NVS',
    'INFY', 'HDB', 'IBN', 'CPNG', 'ET', 'EPD', 'MPLX', 'CB', 'BK', 'STX', 'AES', 'MT', 'TS', 'AGI', 'WPM', 'FNV', 'AEM', 'GOLD', 'NEM', 'PAAS', 'KGC', 'AU',
    'CRWV', 'VRT', 'LIN', 'ACN', 'ETN', 'TT', 'JCI', 'MDT', 'AON', 'WTW', 'AIG', 'PRU', 'MET', 'ALL', 'TRV', 'PGR', 'SCHW', 'ICE', 'CME',
  ]);
  const REDDIT_NOISE_SYMS = new Set([
    'OG', 'TP', 'OR', 'RE', 'CD', 'API', 'AI', 'IT', 'ON', 'DD', 'ATH', 'IPO', 'ETF', 'GDP', 'CPI', 'FED', 'SEC', 'USD', 'USA', 'CEO', 'CFO', 'CTO', 'COO', 'EPS', 'PE', 'FOMO', 'YOLO', 'HODL', 'MOON', 'BEAR', 'BULL', 'LONG', 'SHORT', 'CALL', 'PUT', 'ALL', 'ANY', 'FOR', 'NOW', 'OUT', 'NEW', 'BIG', 'LOW', 'HIGH', 'ONE', 'TWO', 'TOP', 'MAN', 'BRO', 'LOL', 'WTF', 'IMO', 'TLDR', 'PSA', 'EOD', 'EOW', 'YOY', 'QOQ', 'APR', 'APY', 'IRA', 'ROTH', '401K', 'CASH', 'DEBT', 'RENT', 'HOME', 'WORK', 'LIFE', 'TIME', 'YEAR', 'WEEK', 'DAYS', 'NEXT', 'REAL', 'GOOD', 'BEST', 'FREE', 'TRUE', 'SAFE', 'OPEN', 'PLAY', 'HOLD', 'SELL', 'BUY', 'RUN', 'DIP', 'GAIN', 'LOSS',
  ]);

  function enrichItems() {
    const raw = S.pulse?.items || [];
    const out = [];
    for (const item of raw) {
      const mr = S.mrBy.get(item.t);
      const en = S.enrichBy.get(item.t);
      const filings = S.secBy.get(item.t) || [];
      const capM = fin(en?.capM) ?? fin(mr?.cap) ?? fin(item.capM);
      const bkt = en?.bkt || mr?.bkt || null;
      const nameStr = item.name || mr?.name || en?.name || '';
      const isEtf = ETF_TICKERS.has(item.t) || ETF_NAME_RE.test(nameStr);
      const isKnownLarge = LARGE_NON_R3000.has(item.t);

      // Filter pure Reddit-only English-word/acronym collisions (e.g. "OR", "TP", "OG", "RE") when not in ST/Yahoo/MR
      if (REDDIT_NOISE_SYMS.has(item.t) && item.sources.length === 1 && item.sources[0] === 'RD' && !mr && !en && item.t !== 'TOP') {
        continue;
      }

      let isSC = false;
      if (isEtf || isKnownLarge) isSC = false;
      else if (capM != null) isSC = capM < 2000;
      else if (bkt === 'MICRO' || bkt === 'SMALL') isSC = true;
      else if (bkt === 'MID' || bkt === 'LARGE') isSC = false;
      else {
        // Truly unmapped cap (not in R3000, not ETF, not known mega-ADR):
        // Only classify as SC if Stocktwits/Yahoo has it as an active ticker with modest watchers (< 50k);
        // otherwise route to ML/LC so foreign large-caps never pollute Small Caps.
        isSC = (item.stRank != null && (item.stWatchers == null || item.stWatchers < 50000)) || (item.stRank == null && item.yhRank == null && (item.rdMentions || 0) < 25);
      }

      const c = fin(en?.c) ?? fin(mr?.c);
      const d1 = fin(en?.d1) ?? fin(mr?.d1);
      const d5 = fin(en?.d5) ?? fin(mr?.d5);
      const x8 = fin(en?.x8) ?? fin(mr?.x);
      const h52 = fin(mr?.h52) ?? fin(en?.h52);
      const off52 = c != null && h52 != null && h52 > 0 ? ((c / h52) - 1) * 100 : null;
      const beatenDown = off52 != null && off52 <= -22;

      // Honest mean-reversion mood labels:
      // - EUPHORIA only when truly extended near highs (NOT a mega beaten-down stock like EOSE popping off lows!)
      // - BOUNCE when a beaten-down stock (>22% off 52w high) pops green
      // - PANIC when dumping sharply below 8 EMA / 5d washout
      let mood = null;
      if ((x8 != null && x8 <= -1.5) || (d5 != null && d5 <= -12) || (d1 != null && d1 <= -6)) {
        mood = 'PANIC';
      } else if ((x8 != null && x8 >= 1.5) || (d5 != null && d5 >= 15) || (d1 != null && d1 >= 6)) {
        mood = beatenDown ? 'BOUNCE' : 'EUPHORIA';
      }
      out.push({ ...item, name: nameStr, capM, bkt, isEtf, isSC, c, d1, d5, x8, h52, off52, beatenDown, filings, mood });
    }
    return out;
  }

  function bookMeter(list) {
    // Transparent 0-100 Crowd Meter (0 = Extreme Panic, 50 = Neutral, 100 = Extreme Euphoria)
    // Driven purely by visible primitives: median 8EMA x ATR, Euphoria vs Panic share, and 5d move direction.
    const withX = list.filter((r) => r.x8 != null);
    const euphN = list.filter((r) => r.mood === 'EUPHORIA').length;
    const bounceN = list.filter((r) => r.mood === 'BOUNCE').length;
    const panicN = list.filter((r) => r.mood === 'PANIC').length;
    const multiN = list.filter((r) => r.sources.length >= 2).length;
    const xs = withX.map((r) => r.x8).sort((a, b) => a - b);
    const medX = xs.length ? xs[Math.floor(xs.length / 2)] : 0;
    const tot = Math.max(1, list.length);
    const netMood = (euphN - panicN) / tot; // -1..+1
    const raw = 50 + (medX * 14) + (netMood * 38) + Math.min(8, multiN * 1.2) * (medX >= 0 ? 1 : -1);
    const score = Math.max(0, Math.min(100, Math.round(raw)));
    const label = score >= 78 ? 'EXTREME EUPHORIA' : score >= 62 ? 'HOT / STRETCHED' : score <= 22 ? 'EXTREME PANIC' : score <= 38 ? 'FEAR / WASHOUT' : 'BALANCED / NEUTRAL';
    const cls = score >= 62 ? 'pos' : score <= 38 ? 'neg' : 'warn';
    return { score, label, cls, medX, euphN, bounceN, panicN, multiN, n: list.length };
  }

  function renderMeterCard(title, m) {
    return `<div class="soc-panel tabular">
      <div class="soc-hd" style="margin-bottom:2px">
        <span class="tt">${title}</span>
        <span style="font-size:13px;font-weight:700" class="${m.cls}">${m.score} / 100 · ${m.label}</span>
      </div>
      <div class="soc-track"><div class="soc-needle" style="left:${m.score}%"></div></div>
      <div class="soc-scale"><span>0 · Extreme Panic</span><span>50 · Neutral</span><span>100 · Extreme Euphoria</span></div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:#9aa1a9;margin-top:6px">
        <span>Med 8EMA × ATR: <b class="ema-c">${sg(m.medX, 2, '×')}</b></span>
        <span>Euphoria: <b class="pos">${m.euphN}</b></span>
        <span>Relief Bounce: <b class="warn">${m.bounceN}</b></span>
        <span>Panic: <b class="neg">${m.panicN}</b></span>
        <span>Multi-Src: <b style="color:#fff">${m.multiN}</b></span>
      </div>
    </div>`;
  }

  function applyFilter(list, f) {
    if (f === 'EUPHORIA') return list.filter((r) => r.mood === 'EUPHORIA');
    if (f === 'PANIC') return list.filter((r) => r.mood === 'PANIC');
    if (f === 'STRETCH') return list.filter((r) => r.x8 != null && Math.abs(r.x8) >= 1.5);
    if (f === 'SEC') return list.filter((r) => r.filings.length > 0);
    if (f === 'MULTI') return list.filter((r) => r.sources.length >= 2);
    return list;
  }

  function renderRow(r) {
    const srcTags = r.sources.map((s) => `<span class="soc-tag ${s.toLowerCase()}">${s}</span>`).join('');
    const etfTag = r.isEtf ? `<span class="soc-tag">ETF</span>` : '';
    const secTag = r.filings.length ? `<span class="soc-tag sec">${esc(r.filings[0].form)}</span>` : '';
    const moodTag = r.mood === 'EUPHORIA' ? `<span class="soc-tag euph">EUPHORIA</span>`
      : r.mood === 'BOUNCE' ? `<span class="soc-tag bounce" title="${r.off52 != null ? `${r.off52.toFixed(0)}% off 52-wk high` : 'Beaten down'}">BOUNCE</span>`
        : r.mood === 'PANIC' ? `<span class="soc-tag panic">PANIC</span>` : '';
    const buzzBits = [];
    if (r.stRank != null) buzzBits.push(`ST #${r.stRank}${r.stWatchers ? ` (${numK(r.stWatchers)} watchers)` : ''}`);
    if (r.rdMentions != null) {
      const surge = r.rdSurgePct != null ? (r.rdSurgePct >= 999 ? 'NEW' : `${r.rdSurgePct > 0 ? '+' : ''}${r.rdSurgePct}%`) : '';
      buzzBits.push(`Reddit ${r.rdMentions} mentions${surge ? ` (${surge})` : ''}`);
    }
    if (r.yhRank != null) buzzBits.push(`Yahoo #${r.yhRank}`);
    if (r.off52 != null && r.off52 <= -22) buzzBits.push(`${r.off52.toFixed(0)}% off 52wH`);

    const rowCls = r.mood === 'PANIC' ? 'panic-row' : (r.mood === 'EUPHORIA' || r.sources.length >= 2 ? 'hot' : '');
    return `<div class="soc-row ${rowCls}" data-soc-sym="${esc(r.t)}">
      <div class="soc-row-top tabular">
        <div>
          <b style="color:#fff;font-size:13.5px">${esc(r.t)}</b>${etfTag}${srcTags}${secTag}${moodTag}
          <span class="mu2" style="font-size:11px;margin-left:6px">${esc((r.name || '').slice(0, 32))}${r.capM != null ? ' · ' + capf(r.capM) : ''}</span>
        </div>
        <div style="text-align:right;white-space:nowrap">
          ${r.x8 != null ? `<b class="ema-c" style="margin-right:7px">${sg(r.x8, 2, '×')}</b>` : ''}
          ${r.d1 != null ? `<span class="${ud(r.d1)}" style="font-weight:600">${sg(r.d1, 1)}</span>` : ''}
          ${r.d5 != null ? `<span class="mu2" style="font-size:11px;margin-left:5px">5d <b class="${ud(r.d5)}">${sg(r.d5, 1)}</b></span>` : ''}
        </div>
      </div>
      <div class="soc-row-mid tabular">
        <span>${buzzBits.join(' · ')}</span>
        <span class="mu2">${r.c != null ? px(r.c) : ''}</span>
      </div>
      ${r.stSummary ? `<div class="soc-summary">${esc(r.stSummary)}</div>` : ''}
    </div>`;
  }

  function paint() {
    const root = document.getElementById('socialRoot');
    if (!root) return;
    if (S.loading && !S.pulse) {
      root.innerHTML = `<div class="soc-shell"><div class="soc-panel mu">Pulling live Stocktwits, Reddit (200), Yahoo Trending (25), and Google News crowd radar…</div></div>`;
      return;
    }
    if (S.pulse?.error) {
      root.innerHTML = `<div class="soc-shell"><div class="soc-panel neg">${esc(S.pulse.error)}</div></div>`;
      return;
    }

    const all = enrichItems();
    const scAll = all.filter((r) => r.isSC);
    const mlAll = all.filter((r) => !r.isSC);
    const scList = applyFilter(scAll, S.scFilter);
    const mlList = applyFilter(mlAll, S.mlFilter);
    const multi = all.filter((r) => r.sources.length >= 2).slice(0, 12);
    const maniaNews = S.pulse?.macroRadar?.mania || [];
    const panicNews = S.pulse?.macroRadar?.panic || [];

    const scMeter = bookMeter(scAll);
    const mlMeter = bookMeter(mlAll);

    root.innerHTML = `<div class="soc-shell">
      <div class="soc-panel soc-bar">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <b style="color:#fff;font-size:13px">SOCIAL SENTIMENT &amp; ARBITRAGE</b>
          <span class="mu2" style="font-size:11.5px">Stocktwits (${S.pulse?.counts?.stocktwits ?? 0}) · Reddit (${S.pulse?.counts?.reddit ?? 0}) · Yahoo (${S.pulse?.counts?.yahoo ?? 0}) · Updated ${esc(mtClock(S.pulse?.asof))}</span>
        </div>
        <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
          <input id="socSearch" class="soc-in" placeholder="Check ticker (SLV, NVDA…)" maxlength="10" autocomplete="off" spellcheck="false">
          <button type="button" class="soc-chip" id="socCheckBtn">Check Crowd</button>
          <button type="button" class="soc-chip" id="socRefreshBtn">${S.loading ? 'Refreshing…' : '↻ Refresh Live'}</button>
        </div>
      </div>

      <div class="soc-meters">
        ${renderMeterCard('Small Cap Crowd Meter (SC < $2B)', scMeter)}
        ${renderMeterCard('Mid & Large Cap Crowd Meter (ML/LC ≥ $2B)', mlMeter)}
      </div>

      ${multi.length ? `<div class="soc-panel" style="padding:7px 11px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">
        <span class="tt ema-c" style="font-size:10.5px;font-weight:700;text-transform:uppercase;margin-right:4px">Peak Crowd Attention (2–3 Platforms):</span>
        ${multi.map((m) => `<button type="button" class="soc-chip tabular" data-soc-sym="${esc(m.t)}"><b>${esc(m.t)}</b> <span class="mu2">${m.sources.join('+')}</span>${m.x8 != null ? ` <span class="ema-c">${sg(m.x8, 1, '×')}</span>` : ''}</button>`).join('')}
      </div>` : ''}

      <div class="soc-macro">
        <div class="soc-panel">
          <div class="soc-hd"><span class="tt pos">Crowd Euphoria, Mania &amp; Squeeze Radar</span><span class="sr">Live Google News · Topping fuel</span></div>
          ${maniaNews.slice(0, 4).map((n) => `<div class="soc-news-item"><a class="soc-link" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><span class="mu2" style="white-space:nowrap;font-size:10.5px">${esc(n.source)}</span></div>`).join('') || '<span class="mu2">No mania headlines right now.</span>'}
        </div>
        <div class="soc-panel">
          <div class="soc-hd"><span class="tt neg">Retail Panic &amp; Capitulation Radar</span><span class="sr">Live Google News · Bounce fuel</span></div>
          ${panicNews.slice(0, 4).map((n) => `<div class="soc-news-item"><a class="soc-link" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><span class="mu2" style="white-space:nowrap;font-size:10.5px">${esc(n.source)}</span></div>`).join('') || '<span class="mu2">No panic headlines right now.</span>'}
        </div>
      </div>

      <div class="soc-split">
        <section class="soc-panel">
          <div class="soc-hd">
            <span class="tt ema-c">Small Cap (SC &lt; $2B) · Promo, Squeeze &amp; Panic (${scList.length})</span>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              <button type="button" class="soc-chip ${S.scFilter === 'ALL' ? 'on' : ''}" data-scf="ALL">All (${scAll.length})</button>
              <button type="button" class="soc-chip ${S.scFilter === 'EUPHORIA' ? 'on' : ''}" data-scf="EUPHORIA">Euphoria</button>
              <button type="button" class="soc-chip ${S.scFilter === 'PANIC' ? 'on' : ''}" data-scf="PANIC">Panic</button>
              <button type="button" class="soc-chip ${S.scFilter === 'STRETCH' ? 'on' : ''}" data-scf="STRETCH">Stretched</button>
              <button type="button" class="soc-chip ${S.scFilter === 'SEC' ? 'on' : ''}" data-scf="SEC">SEC Flag</button>
            </div>
          </div>
          <div class="soc-list">
            ${scList.slice(0, 60).map(renderRow).join('') || '<div class="mu2" style="padding:14px">No Small Caps match this filter right now.</div>'}
          </div>
        </section>

        <section class="soc-panel">
          <div class="soc-hd">
            <span class="tt bb-c">Mid &amp; Large Cap (ML/LC ≥ $2B) · Euphoria &amp; Panic (${mlList.length})</span>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              <button type="button" class="soc-chip ${S.mlFilter === 'ALL' ? 'on' : ''}" data-mlf="ALL">All (${mlAll.length})</button>
              <button type="button" class="soc-chip ${S.mlFilter === 'EUPHORIA' ? 'on' : ''}" data-mlf="EUPHORIA">Euphoria</button>
              <button type="button" class="soc-chip ${S.mlFilter === 'PANIC' ? 'on' : ''}" data-mlf="PANIC">Panic</button>
              <button type="button" class="soc-chip ${S.mlFilter === 'STRETCH' ? 'on' : ''}" data-mlf="STRETCH">Stretched</button>
              <button type="button" class="soc-chip ${S.mlFilter === 'MULTI' ? 'on' : ''}" data-mlf="MULTI">Multi-Src</button>
            </div>
          </div>
          <div class="soc-list">
            ${mlList.slice(0, 60).map(renderRow).join('') || '<div class="mu2" style="padding:14px">No Mid/Large Caps match this filter right now.</div>'}
          </div>
        </section>
      </div>

      <div class="soc-mbg" id="socModalBg" hidden>
        <div class="soc-modal" role="dialog" aria-modal="true">
          <div class="soc-mhd">
            <div style="display:flex;align-items:center;gap:10px">
              <b id="socModSym" style="font-size:17px;color:#fff">—</b>
              <span id="socModMeta" class="tabular mu" style="font-size:12px"></span>
            </div>
            <div style="display:flex;align-items:center;gap:6px">
              <button type="button" class="soc-chip" data-soc-tf="2m">2M</button>
              <button type="button" class="soc-chip" data-soc-tf="10m">10M</button>
              <button type="button" class="soc-chip" data-soc-tf="1h">1H</button>
              <button type="button" class="soc-chip on" data-soc-tf="D">D</button>
              <button type="button" class="soc-chip" id="socToWl">Open in Watchlist ↗</button>
              <button type="button" class="soc-chip" id="socModClose">× Close</button>
            </div>
          </div>
          <div class="soc-mbody">
            <div class="soc-mchart" id="socModChart"></div>
            <div class="soc-mside" id="socModSide"></div>
          </div>
        </div>
      </div>
    </div>`;

    if (S.modalSym) paintModal();
  }

  function ensureTickerSocial(sym) {
    if (!sym || S.tickerCache.has(sym) || S.tickerPending.has(sym)) return;
    S.tickerPending.add(sym);
    fetchDossierApi('social-ticker', `ticker=${encodeURIComponent(sym)}`)
      .then((j) => { S.tickerCache.set(sym, j); if (S.modalSym === sym) paintModalSide(); })
      .catch((e) => { S.tickerCache.set(sym, { ticker: sym, error: String(e?.message || e) }); if (S.modalSym === sym) paintModalSide(); })
      .finally(() => { S.tickerPending.delete(sym); });
  }

  function paintModalSide() {
    const side = document.getElementById('socModSide');
    if (!side || !S.modalSym) return;
    const sym = S.modalSym;
    const d = S.tickerCache.get(sym);
    if (!d) { side.innerHTML = `<div class="mu2" style="padding:14px">Pulling live Stocktwits stream, Bull/Bear %, velocity &amp; Google News for ${esc(sym)}…</div>`; return; }
    if (d.error) { side.innerHTML = `<div class="soc-flag high">${esc(d.error)}</div>`; return; }

    const st = d.stocktwits || {}, rd = d.reddit;
    const mr = S.mrBy.get(sym), en = S.enrichBy.get(sym);
    const c = fin(en?.c) ?? fin(mr?.c), h52 = fin(mr?.h52) ?? fin(en?.h52);
    const x8 = fin(en?.x8) ?? fin(mr?.x);
    const off52 = c != null && h52 != null && h52 > 0 ? ((c / h52) - 1) * 100 : null;
    const beatenDown = off52 != null && off52 <= -22;

    // Transparent 0-100 ticker Crowd Meter: combines Stocktwits Bull/Bear %, 8EMA x ATR stretch, and caps upside if deeply beaten down off 52wH
    const sentPart = st.bullPct != null ? (st.bullPct - 50) * 0.65 : 0; // -32.5 .. +32.5
    const xPart = x8 != null ? Math.max(-22, Math.min(22, x8 * 9)) : 0;
    const velBoost = st.msgsPerHour != null && st.msgsPerHour >= 25 ? (sentPart >= 0 ? 6 : -6) : 0;
    let rawScore = Math.max(0, Math.min(100, Math.round(50 + sentPart + xPart + velBoost)));
    if (beatenDown && rawScore > 64) rawScore = 64; // Beaten-down stock (like EOSE) caps at Relief Bounce, never Extreme Euphoria
    const mLbl = beatenDown && rawScore >= 55 ? 'RELIEF BOUNCE / BAGHOLDER HOPE'
      : rawScore >= 78 ? 'EXTREME EUPHORIA'
        : rawScore >= 62 ? 'HOT / CROWDED LONG'
          : rawScore <= 22 ? 'EXTREME PANIC'
            : rawScore <= 38 ? 'FEAR / CAPITULATION'
              : 'NEUTRAL';
    const mCls = beatenDown && rawScore >= 55 ? 'warn' : rawScore >= 62 ? 'pos' : rawScore <= 38 ? 'neg' : 'mu';

    const bullW = st.bullPct != null ? st.bullPct : 50;
    const bearW = st.bearPct != null ? st.bearPct : 50;
    const flagsHtml = (d.flags || []).length
      ? d.flags.map((f) => `<div class="soc-flag ${esc(f.level)}"><b>${f.level === 'high' ? '⚠ HIGH' : f.level === 'warn' ? '⚠ WATCH' : 'ℹ CROWD'}:</b> ${esc(f.label)}</div>`).join('')
      : `<div class="soc-sub mu2">No promo, dilution, or extreme euphoria/panic flags in the last ${st.msgsSampled || 0} posts.</div>`;

    side.innerHTML = `
      <div class="soc-sub tabular">
        <div class="soc-hd" style="margin-bottom:2px">
          <span class="tt">Crowd Meter</span>
          <span class="${mCls}" style="font-size:12px;font-weight:700">${rawScore} / 100 · ${mLbl}</span>
        </div>
        <div class="soc-track"><div class="soc-needle" style="left:${rawScore}%"></div></div>
        <div class="soc-scale"><span>0 · Panic</span><span>50 · Neutral</span><span>100 · Euphoria</span></div>
        <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#8d949e;margin-top:4px">
          <span>8EMA × ATR: <b class="ema-c">${sg(x8, 2, '×')}</b></span>
          <span>Off 52w High: <b class="${beatenDown ? 'warn' : 'mu'}">${off52 != null ? off52.toFixed(0) + '%' : 'n/a'}</b></span>
        </div>
      </div>

      <div class="soc-sub tabular">
        <div class="soc-hd" style="margin-bottom:4px">
          <span class="tt">Live Retail Sentiment (Stocktwits)</span>
          <span class="sr">${st.tagged || 0} tagged of ${st.msgsSampled || 0} posts</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700">
          <span class="pos">${st.bullPct != null ? st.bullPct + '% Bullish' : 'No tags'}</span>
          <span class="neg">${st.bearPct != null ? st.bearPct + '% Bearish' : ''}</span>
        </div>
        ${st.tagged ? `<div class="soc-meter"><div class="soc-meter-b" style="width:${bullW}%"></div><div class="soc-meter-r" style="width:${bearW}%"></div></div>` : ''}
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#9aa1a9;margin-top:4px">
          <span>Velocity: <b style="color:#fff">${st.msgsPerHour != null ? st.msgsPerHour + ' msgs/hr' : 'n/a'}</b></span>
          <span>Watchers: <b style="color:#fff">${numK(st.watchers)}</b></span>
        </div>
        ${rd ? `<div style="margin-top:5px;padding-top:5px;border-top:1px solid #222732;font-size:11px;color:#cfd3d8"><b>Reddit (24h):</b> #${rd.rank} · ${rd.mentions} mentions (${rd.surgePct != null ? (rd.surgePct >= 999 ? 'NEW' : sg(rd.surgePct, 0)) : '—'}) · ${rd.upvotes} upvotes</div>` : ''}
        ${st.trendingSummary ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #222732;font-size:11.5px;color:#d8dce2;line-height:1.4"><b>Live Crowd Theme:</b> ${esc(st.trendingSummary)}</div>` : ''}
      </div>

      <div>
        <div class="soc-hd" style="margin-bottom:5px"><span class="tt">Trap, Promo &amp; Crowd Flags</span></div>
        ${flagsHtml}
      </div>

      ${(d.news || []).length ? `<div>
        <div class="soc-hd" style="margin-bottom:5px"><span class="tt">Breaking Google News (7d)</span></div>
        <div class="soc-sub">${d.news.map((n) => `<div class="soc-news-item"><a class="soc-link" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a></div>`).join('')}</div>
      </div>` : ''}

      <div>
        <div class="soc-hd" style="margin-bottom:5px"><span class="tt">Latest Live Retail Stream</span><span class="sr">12h MT</span></div>
        ${(st.messages || []).slice(0, 8).map((m) => `<div class="soc-post">
          <div class="soc-post-hd">
            <span><b style="color:#cfd3d8">@${esc(m.user)}</b>${m.sentiment ? ` <span class="${m.sentiment === 'Bullish' ? 'pos' : 'neg'}">${esc(m.sentiment)}</span>` : ''}</span>
            <span>${esc(mtClock(m.at))}</span>
          </div>
          <div class="soc-post-bd">${esc(m.body)}</div>
        </div>`).join('') || '<div class="mu2">No recent Stocktwits messages found.</div>'}
      </div>`;
  }

  async function paintModalChart() {
    const cHost = document.getElementById('socModChart');
    if (!cHost || !S.modalSym) return;
    const sym = S.modalSym, tf = S.modalTf;
    document.querySelectorAll('#socModalBg [data-soc-tf]').forEach((b) => b.classList.toggle('on', b.dataset.socTf === tf));
    if (typeof window.radarFetchBars !== 'function') {
      cHost.innerHTML = '<div style="padding:20px;color:#9aa1a9">Chart feed not ready.</div>';
      return;
    }
    cHost.innerHTML = '<div style="padding:20px;color:#9aa1a9">Loading chart…</div>';
    try {
      const raw = await window.radarFetchBars(sym, tf);
      if (S.modalSym !== sym || S.modalTf !== tf) return;
      attachChart(cHost, normalizeBars(raw), { tf, ticker: sym, key: `soc:${sym}`, fills: [], note: '' });
    } catch (e) {
      if (S.modalSym === sym) cHost.innerHTML = `<div style="padding:20px;color:#c46b72">${esc(e?.message || 'Chart unavailable.')}</div>`;
    }
  }

  function paintModal() {
    const bg = document.getElementById('socModalBg');
    if (!bg) return;
    if (!S.modalSym) { bg.hidden = true; return; }
    bg.hidden = false;
    const sym = S.modalSym;
    const mr = S.mrBy.get(sym), en = S.enrichBy.get(sym);
    const price = en?.c ?? mr?.c, d1 = en?.d1 ?? mr?.d1, d5 = en?.d5 ?? mr?.d5, x8 = en?.x8 ?? mr?.x;
    const symEl = document.getElementById('socModSym'), metaEl = document.getElementById('socModMeta');
    if (symEl) symEl.textContent = sym;
    if (metaEl) {
      metaEl.innerHTML = [
        price != null ? `<b style="color:#fff">${px(price)}</b>` : '',
        d1 != null ? `<span class="${ud(d1)}">${sg(d1, 1)} 1d</span>` : '',
        d5 != null ? `<span class="${ud(d5)}">${sg(d5, 1)} 5d</span>` : '',
        x8 != null ? `<span class="ema-c">${sg(x8, 2, '×')} 8EMA×ATR</span>` : '',
      ].filter(Boolean).join(' · ');
    }
    ensureTickerSocial(sym);
    paintModalSide();
    paintModalChart();
  }

  function openTicker(sym) {
    sym = String(sym || '').trim().toUpperCase().replace(/^\$/, '');
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(sym)) return;
    S.modalSym = sym;
    paintModal();
  }

  function boot() {
    const root = document.getElementById('socialRoot');
    if (!root || S.mounted) return;
    S.mounted = true;
    if (!document.getElementById('socialTabCss')) {
      const st = document.createElement('style');
      st.id = 'socialTabCss';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    root.addEventListener('click', (e) => {
      if (e.target.closest('#socModClose') || e.target === document.getElementById('socModalBg')) {
        S.modalSym = null;
        const bg = document.getElementById('socModalBg');
        if (bg) bg.hidden = true;
        return;
      }
      if (e.target.closest('#socToWl') && S.modalSym) {
        const sym = S.modalSym;
        S.modalSym = null;
        const bg = document.getElementById('socModalBg');
        if (bg) bg.hidden = true;
        window.radarSetSelected?.(sym);
        document.querySelector('.view-tab[data-view="today"]')?.click();
        return;
      }
      if (e.target.closest('#socRefreshBtn')) { loadPulse(true); return; }
      if (e.target.closest('#socCheckBtn')) { const inp = document.getElementById('socSearch'); if (inp?.value) openTicker(inp.value); return; }
      const tfb = e.target.closest('[data-soc-tf]');
      if (tfb) { S.modalTf = tfb.dataset.socTf; paintModalChart(); return; }
      const scf = e.target.closest('[data-scf]');
      if (scf) { S.scFilter = scf.dataset.scf; paint(); return; }
      const mlf = e.target.closest('[data-mlf]');
      if (mlf) { S.mlFilter = mlf.dataset.mlf; paint(); return; }
      if (e.target.closest('a')) return;
      const row = e.target.closest('[data-soc-sym]');
      if (row) { openTicker(row.dataset.socSym); }
    });
    root.addEventListener('keydown', (e) => {
      if (e.target?.id === 'socSearch') {
        e.stopPropagation();
        if (e.key === 'Enter') openTicker(e.target.value);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.modalSym) {
        S.modalSym = null;
        const bg = document.getElementById('socModalBg');
        if (bg) bg.hidden = true;
      }
    });
    window.addEventListener('resize', () => {
      const c = document.getElementById('socModChart');
      if (c && S.modalSym) redraw(c);
    });
    // Load lazily when Social tab is clicked
    document.querySelector('.view-tab[data-view="social"]')?.addEventListener('click', () => {
      if (!S.pulse && !S.loading) loadPulse(false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
