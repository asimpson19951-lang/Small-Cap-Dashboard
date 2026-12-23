// social-tab.mjs: Social V1.2 — Social Arbitrage Power-Up (Dec 23, 2026)
// Split strictly by Two Systems doctrine (NEVER blended):
//   LEFT  = Small Cap (SC < $2B) Social, Squeeze, Promo, Dilution & Panic Radar
//   RIGHT = Mid & Large Cap (ML/LC >= $2B) Crowd Euphoria, Panic & Theme Radar
// 100% $0/mo, 0% AI quota: StockTwits Trending + Live Streams + ApeWisdom Reddit 200 + Yahoo Trending 25 + Google News RSS,
// cross-referenced against Breadth/Groups, Themes Matrix, MR Map (8EMA x ATR, z20, 52wH), Now-Stretch (intraday HOD/O),
// Watchlist Enrich (BB, dilMap), Headlines Index, SEC Filings, and live SEC EDGAR Dossier (SC left pane only).
import { attachChart, normalizeBars, redraw } from './chart-core.mjs?v=V2.28.2';

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const LOCAL_API_BASE = 'http://127.0.0.1:8782';
const MINUS = '−';

const fin = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sg = (v, d = 1, u = '%') => { v = fin(v); return v == null ? 'n/a' : `${v > 0.004 ? '+' : v < -0.004 ? MINUS : ''}${Math.abs(v).toFixed(d)}${u}`; };
const ud = (v) => { v = fin(v); return v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? 'pos' : 'neg'; };
const px = (v) => { v = fin(v); return v == null ? 'n/a' : `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`; };
const capf = (m) => { m = fin(m); return m == null ? '' : m >= 1e6 ? `$${(m / 1e6).toFixed(1)}T` : m >= 1000 ? `$${(m / 1000).toFixed(1)}B` : `$${Math.round(m)}M`; };
const numK = (n) => { n = fin(n); return n == null ? 'n/a' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(Math.round(n)); };
const normKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const mtClock = (iso) => {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms)) + ' MT';
};

export const ETF_TICKERS = new Set([
  'SPY', 'QQQ', 'IWM', 'DIA', 'VOO', 'VTI', 'VT', 'VXUS', 'VTV', 'VUG', 'VIG', 'VYM', 'SCHD', 'SCHG', 'SGOV', 'BIL', 'SHV', 'SHY', 'IEF', 'TLT', 'BND', 'AGG', 'HYG', 'LQD',
  'SLV', 'GLD', 'IAU', 'GDX', 'GDXJ', 'SIL', 'USO', 'UNG', 'BOIL', 'KOLD', 'URA', 'URNM', 'COPX', 'DBA',
  'SOXL', 'SOXS', 'TQQQ', 'SQQQ', 'UPRO', 'SPXU', 'SPXL', 'TNA', 'TZA', 'LABU', 'LABD', 'UVXY', 'VXX', 'SVXY', 'VIXY', 'TSLL', 'NVDL', 'MSTU', 'MSTX', 'CONL', 'MSTY', 'ULTY', 'NVDY', 'CONY',
  'IBIT', 'FBTC', 'BITO', 'ETHA', 'GBTC', 'ARKK', 'ARKG', 'ARKW', 'JEPI', 'JEPQ', 'AVUV', 'AVDV', 'EEM', 'EFA', 'FXI', 'KWEB', 'ASHR', 'EWZ', 'EWJ', 'INDA',
  'XLF', 'XLE', 'XLK', 'XLV', 'XLI', 'XLP', 'XLY', 'XLU', 'XLB', 'XLRE', 'XLC', 'SMH', 'SOXX', 'XBI', 'KRE', 'IGV', 'ITA', 'OIH', 'XOP', 'XHB', 'ITB', 'TAN', 'FFR', 'VPN', 'VRP',
]);
export const ETF_NAME_RE = /\b(ETF|Trust|Fund|Funds|iShares|Vanguard|ProShares|Direxion|Invesco|Schwab Strategic|First Trust|Global X|SPDR|Commodity|Treasury|Bond|Dividend|Index|YieldMax|GraniteShares|Defiance|Roundhill|REX Shares|2x Long|2x Short|3x Bull|3x Bear|UltraPro|Exchange-Traded)\b/i;
export const LARGE_NON_R3000 = new Set([
  'BABA', 'TSM', 'ASML', 'NVO', 'TM', 'SONY', 'SAP', 'SHEL', 'TTE', 'BP', 'HSBC', 'UBS', 'RY', 'TD', 'BMO', 'BNS', 'BHP', 'RIO', 'VALE',
  'PDD', 'JD', 'BIDU', 'NTES', 'TCEHY', 'BYDDY', 'NIO', 'XPEV', 'LI', 'SE', 'GRAB', 'NU', 'MELI', 'SHOP', 'SPOT', 'ARM', 'AZN', 'SNY', 'GSK', 'NVS',
  'INFY', 'HDB', 'IBN', 'CPNG', 'ET', 'EPD', 'MPLX', 'CB', 'BK', 'STX', 'AES', 'MT', 'TS', 'AGI', 'WPM', 'FNV', 'AEM', 'GOLD', 'NEM', 'PAAS', 'KGC', 'AU',
  'CRWV', 'VRT', 'LIN', 'ACN', 'ETN', 'TT', 'JCI', 'MDT', 'AON', 'WTW', 'AIG', 'PRU', 'MET', 'ALL', 'TRV', 'PGR', 'SCHW', 'ICE', 'CME',
]);
export const REDDIT_NOISE_SYMS = new Set([
  'OG', 'TP', 'OR', 'RE', 'CD', 'API', 'AI', 'IT', 'ON', 'DD', 'ATH', 'IPO', 'ETF', 'GDP', 'CPI', 'FED', 'SEC', 'USD', 'USA', 'CEO', 'CFO', 'CTO', 'COO', 'EPS', 'PE', 'FOMO', 'YOLO', 'HODL', 'MOON', 'BEAR', 'BULL', 'LONG', 'SHORT', 'CALL', 'PUT', 'ALL', 'ANY', 'FOR', 'NOW', 'OUT', 'NEW', 'BIG', 'LOW', 'HIGH', 'ONE', 'TWO', 'TOP', 'MAN', 'BRO', 'LOL', 'WTF', 'IMO', 'TLDR', 'PSA', 'EOD', 'EOW', 'YOY', 'QOQ', 'APR', 'APY', 'IRA', 'ROTH', '401K', 'CASH', 'DEBT', 'RENT', 'HOME', 'WORK', 'LIFE', 'TIME', 'YEAR', 'WEEK', 'DAYS', 'NEXT', 'REAL', 'GOOD', 'BEST', 'FREE', 'TRUE', 'SAFE', 'OPEN', 'PLAY', 'HOLD', 'SELL', 'BUY', 'RUN', 'DIP', 'GAIN', 'LOSS',
]);

// ---------- PURE SOCIAL V1.2 ENGINE (EXPORTED & UNIT-TESTED) ----------

export function buildSectorLookup({ mrmapBy, breadthGroups, themesMatrix }) {
  const bgGroupByNorm = new Map();
  for (const g of breadthGroups?.groups || []) {
    if (!g?.group) continue;
    bgGroupByNorm.set(normKey(g.group), g);
  }

  const sectorEtfs = breadthGroups?.leaders?.sector_etfs || breadthGroups?.tape?.sector_etfs || [];
  const themeByTicker = new Map();
  for (const th of themesMatrix?.themes || []) {
    const gNorm = normKey(th.name);
    const bgMatch = bgGroupByNorm.get(gNorm)
      || [...bgGroupByNorm.values()].find((g) => {
        const gn = normKey(g.group);
        return gn.includes(gNorm) || gNorm.includes(gn);
      }) || null;
    for (const m of th.members || []) {
      const sym = String(m?.t || m || '').toUpperCase();
      if (!sym || themeByTicker.has(sym)) continue;
      const d1 = fin(bgMatch?.d1_mean) ?? fin(bgMatch?.d1_med) ?? fin(th.d1);
      const d5 = fin(bgMatch?.d5_mean) ?? fin(bgMatch?.d5_med) ?? fin(th.d5);
      themeByTicker.set(sym, {
        label: bgMatch?.group || th.name,
        etf: null,
        groupD1: d1,
        groupD5: d5,
        above8Pct: fin(bgMatch?.above8_pct),
        source: 'GROUP',
      });
    }
  }

  // Pre-aggregate industry peer stats from mrmap so each ticker's peer avg excludes itself
  const indBuckets = new Map();
  if (mrmapBy && typeof mrmapBy.values === 'function') {
    for (const row of mrmapBy.values()) {
      const ind = row?.indName;
      const d1 = fin(row?.d1);
      if (!ind || d1 == null) continue;
      let b = indBuckets.get(ind);
      if (!b) { b = { sum: 0, count: 0, byTicker: new Map() }; indBuckets.set(ind, b); }
      b.sum += d1;
      b.count += 1;
      b.byTicker.set(String(row.t).toUpperCase(), d1);
    }
  }

  function matchSectorEtf(rawName) {
    if (!rawName || !sectorEtfs.length) return null;
    const target = normKey(rawName);
    if (!target) return null;
    return sectorEtfs.find((e) => {
      const en = normKey(e.name);
      return en === target || en.includes(target) || target.includes(en)
        || ((target.includes('tech') || target.includes('electronic') || target.includes('software') || target.includes('semi')) && e.t === 'XLK')
        || ((target.includes('health') || target.includes('bio') || target.includes('pharma') || target.includes('medical')) && e.t === 'XLV')
        || ((target.includes('comm') || target.includes('media') || target.includes('telecom')) && e.t === 'XLC')
        || ((target.includes('finan') || target.includes('bank') || target.includes('insur')) && e.t === 'XLF')
        || ((target.includes('industr') || target.includes('aero') || target.includes('defense') || target.includes('transport') || target.includes('producer')) && e.t === 'XLI')
        || ((target.includes('energy') && !target.includes('nonenergy') && e.t === 'XLE'))
        || ((target.includes('discret') || target.includes('retail') || target.includes('consumercyc') || target.includes('consumerserv') || target.includes('auto')) && e.t === 'XLY')
        || ((target.includes('staple') || target.includes('consumerdef') || target.includes('consumernon')) && e.t === 'XLP')
        || ((target.includes('mater') || target.includes('mineral') || target.includes('metal') || target.includes('mining') || target.includes('chemical')) && e.t === 'XLB')
        || ((target.includes('util')) && e.t === 'XLU')
        || ((target.includes('real') || target.includes('reit')) && e.t === 'XLRE');
    }) || null;
  }

  function matchGroupByKeyword(rawName) {
    if (!rawName || !bgGroupByNorm.size) return null;
    const t = normKey(rawName);
    if (!t) return null;
    const direct = bgGroupByNorm.get(t);
    if (direct) return direct;
    const rules = [
      [/semi/, 'SEMICONDUCTORS'],
      [/biotech|pharma|health/, 'HEALTHCARE AND BIOTECH'],
      [/cyber/, 'CYBERSECURITY'],
      [/quantum/, 'QUANTUM'],
      [/nuclear|uranium/, 'NUCLEAR AND URANIUM'],
      [/crypto|bitcoin|blockchain/, 'CRYPTO STOCKS'],
      [/space|aerospace|defense/, 'SPACE AND DEFENSE'],
      [/robot/, 'ROBOTICS'],
      [/metal|mining|mineral|gold|silver|copper|rareearth/, 'METALS AND MINING'],
      [/software|cloud|saas/, 'SOFTWARE AND CLOUD'],
      [/fintech|payment/, 'FINTECH'],
      [/bank|finan/, 'FINANCIALS'],
      [/oil|gas|energy/, 'ENERGY'],
    ];
    for (const [rx, grp] of rules) {
      if (rx.test(t) && bgGroupByNorm.has(normKey(grp))) {
        return bgGroupByNorm.get(normKey(grp));
      }
    }
    return null;
  }

  function resolve(ticker, { secName = null, indName = null, itemSector = null } = {}) {
    const sym = String(ticker || '').toUpperCase();
    // 1. Direct Theme / Breadth Group membership
    if (themeByTicker.has(sym)) return themeByTicker.get(sym);

    // 2. Direct Breadth Group keyword match on industry/sector
    const grpHit = matchGroupByKeyword(indName) || matchGroupByKeyword(itemSector);
    if (grpHit && (fin(grpHit.d1_mean) ?? fin(grpHit.d1_med)) != null) {
      return {
        label: grpHit.group,
        etf: null,
        groupD1: fin(grpHit.d1_mean) ?? fin(grpHit.d1_med),
        groupD5: fin(grpHit.d5_mean) ?? fin(grpHit.d5_med),
        above8Pct: fin(grpHit.above8_pct),
        source: 'GROUP',
      };
    }

    // 3. Sector ETF from Breadth/Groups leaders (XLK, XLV, XLE, etc.)
    const etf = matchSectorEtf(secName) || matchSectorEtf(itemSector);
    if (etf && fin(etf.d1) != null) {
      return {
        label: etf.name,
        etf: etf.t,
        groupD1: fin(etf.d1),
        groupD5: fin(etf.d5),
        above8Pct: null,
        source: 'SECTOR',
      };
    }

    // 4. Industry peer mean from MR Map (excluding self, >= 3 peers)
    if (indName && indBuckets.has(indName)) {
      const b = indBuckets.get(indName);
      const selfD1 = b.byTicker.get(sym);
      const peerCount = selfD1 != null ? b.count - 1 : b.count;
      if (peerCount >= 3) {
        const peerMean = (b.sum - (selfD1 ?? 0)) / peerCount;
        return {
          label: indName,
          etf: null,
          groupD1: Number(peerMean.toFixed(2)),
          groupD5: null,
          above8Pct: null,
          source: 'INDUSTRY',
        };
      }
    }
    return null;
  }

  return { resolve, themeByTicker, bgGroupByNorm, sectorEtfs };
}

export function classifyPackRegime(stockD1, bench) {
  const d1 = fin(stockD1);
  const g1 = fin(bench?.groupD1);
  if (d1 == null || g1 == null) return null;
  const relD1 = Number((d1 - g1).toFixed(2));
  const label = bench.etf ? `${bench.label} (${bench.etf})` : bench.label;

  // LONE WOLF: Stock moving >= +10% or <= -10% while sector/group is near flat (< 2.5%)
  if (Math.abs(d1) >= 10 && Math.abs(g1) < 2.5) {
    const dir = d1 > 0 ? 'UP' : 'DOWN';
    return {
      kind: 'LONE_WOLF',
      badge: 'LONE WOLF',
      direction: dir,
      label,
      groupD1: g1,
      relD1,
      note: dir === 'UP'
        ? `Idiosyncratic +${d1.toFixed(1)}% surge vs flat ${label} (${sg(g1, 1)}) — prime mean-reversion fade watch`
        : `Idiosyncratic ${sg(d1, 1)} dump vs flat ${label} (${sg(g1, 1)}) — prime mean-reversion bounce watch`,
    };
  }

  // SECTOR PACK: Whole theme/group moving >= 3% in the same direction as the stock
  if (Math.abs(g1) >= 3.0 && d1 * g1 > 0 && Math.abs(d1) >= 2.0) {
    const dir = g1 > 0 ? 'UP' : 'DOWN';
    return {
      kind: 'SECTOR_PACK',
      badge: 'SECTOR PACK',
      direction: dir,
      label,
      groupD1: g1,
      relD1,
      note: `Moving with ${label} (${sg(g1, 1)}) — respect the macro/theme wave`,
    };
  }

  return {
    kind: 'NEUTRAL',
    badge: null,
    direction: null,
    label,
    groupD1: g1,
    relD1,
    note: `${label} ${sg(g1, 1)} (rel ${sg(relD1, 1)})`,
  };
}

export function classifyDivergence({
  d1 = null,
  d5 = null,
  x8 = null,
  e8p = null,
  z20 = null,
  bbOut = null,
  off52 = null,
  offHodPct = null,
  intradayChg = null,
  buzzScore = null,
  sourcesCount = 0,
  stRank = null,
  bullPct = null,
  msgsPerHour = null,
  tagged = null,
} = {}) {
  const _d1 = fin(d1), _d5 = fin(d5), _x8 = fin(x8), _e8p = fin(e8p), _z20 = fin(z20), _bbOut = fin(bbOut);
  const _off52 = fin(off52), _offHod = fin(offHodPct), _intra = fin(intradayChg);
  const _buzz = fin(buzzScore), _stRank = fin(stRank), _bull = fin(bullPct), _mph = fin(msgsPerHour);
  const _tagged = fin(tagged);

  // HARD GUARD (EOSE rule): deeply beaten-down stock (>22% off 52w high) is NEVER labeled Euphoria or Euphoria Stall!
  const beatenDown = _off52 != null && _off52 <= -22;

  const highHeat = (_buzz != null && _buzz >= 55)
    || sourcesCount >= 2
    || (_stRank != null && _stRank <= 15)
    || (_mph != null && _mph >= 20);

  const hasLiveSent = _bull != null && (_tagged == null || _tagged >= 3);

  // Price stalling / rolling over off HOD or negative intraday momentum
  const offHodStall = _offHod != null && _offHod <= -3.0;
  const negIntraday = _intra != null && _intra <= -1.0;
  const redAfterRun = _d1 != null && _d1 < 0 && ((_d5 != null && _d5 >= 10) || (_x8 != null && _x8 >= 1.2));
  const priceStalling = offHodStall || negIntraday || redAfterRun;

  // Deeply beaten down or stretched below 8 EMA / BB
  const stretchedDown = beatenDown
    || (_x8 != null && _x8 <= -1.5)
    || (_e8p != null && _e8p <= -8)
    || (_bbOut != null && _bbOut <= -1.5)
    || (_z20 != null && _z20 <= -1.8)
    || (_d5 != null && _d5 <= -12)
    || (_d1 != null && _d1 <= -8);

  let divergence = null;

  // 1. EUPHORIA STALL: High social heat + >=80% bullish (or high-heat extended proxy) while price is off HOD / negative intraday
  if (!beatenDown && highHeat && priceStalling) {
    if (hasLiveSent && _bull >= 80) {
      divergence = {
        kind: 'EUPHORIA_STALL',
        badge: 'EUPHORIA STALL',
        confirmed: true,
        reason: `${_bull}% Bullish crowd${_mph != null ? ` (${_mph} msgs/hr)` : ''} while price is ${offHodStall ? `${_offHod.toFixed(1)}% off HOD` : negIntraday ? `${sg(_intra, 1)} intraday` : `${sg(_d1, 1)} 1d after ${sg(_d5, 1)} 5d`} — classic retail bagholder handoff`,
      };
    } else if (!hasLiveSent && ((_buzz != null && _buzz >= 65) || sourcesCount >= 2 || (_stRank != null && _stRank <= 10)) && ((_x8 != null && _x8 >= 1.2) || (_d5 != null && _d5 >= 15))) {
      divergence = {
        kind: 'EUPHORIA_STALL',
        badge: 'EUPHORIA STALL',
        confirmed: false,
        reason: `Peak crowd heat on extended mover (${_x8 != null ? `${sg(_x8, 2, '×')} 8EMA` : `${sg(_d5, 1)} 5d`}) while stalling (${offHodStall ? `${_offHod.toFixed(1)}% off HOD` : negIntraday ? `${sg(_intra, 1)} intraday` : `${sg(_d1, 1)} 1d`}) — click row to verify live Bull%`,
      };
    }
  }

  // 2. CAPITULATION FLUSH: High social heat + <=30% bullish (extreme bearish panic) while beaten down / stretched below 8 EMA or BB
  if (!divergence && highHeat && stretchedDown) {
    if (hasLiveSent && _bull <= 30) {
      divergence = {
        kind: 'CAPITULATION_FLUSH',
        badge: 'CAPITULATION FLUSH',
        confirmed: true,
        reason: `Extreme panic (${_bull}% Bullish / ${100 - _bull}% Bearish) while ${beatenDown ? `${_off52.toFixed(0)}% off 52wH` : _x8 != null ? `${sg(_x8, 2, '×')} 8EMA` : `${sg(_d1, 1)} 1d`} — prime panic bounce watch`,
      };
    } else if (!hasLiveSent && ((_x8 != null && _x8 <= -1.8) || (_z20 != null && _z20 <= -2.0) || (_bbOut != null && _bbOut <= -2.0) || (_d1 != null && _d1 <= -10) || (_d5 != null && _d5 <= -18))) {
      divergence = {
        kind: 'CAPITULATION_FLUSH',
        badge: 'CAPITULATION FLUSH',
        confirmed: false,
        reason: `High crowd heat into severe washout (${_x8 != null ? `${sg(_x8, 2, '×')} 8EMA` : ''}${_z20 != null && _z20 <= -1.8 ? ` · z20 ${_z20.toFixed(1)}σ` : ''}${_d1 != null ? ` · ${sg(_d1, 1)} 1d` : ''}) — prime panic bounce watch`,
      };
    }
  }

  // Honest baseline mood (preserves EOSE beaten-down RELIEF BOUNCE fix!)
  let mood = null;
  if (divergence?.kind === 'CAPITULATION_FLUSH') {
    mood = 'PANIC';
  } else if ((_x8 != null && _x8 <= -1.5) || (_d5 != null && _d5 <= -12) || (_d1 != null && _d1 <= -6)) {
    mood = 'PANIC';
  } else if ((_x8 != null && _x8 >= 1.5) || (_d5 != null && _d5 >= 15) || (_d1 != null && _d1 >= 6)) {
    mood = beatenDown ? 'BOUNCE' : 'EUPHORIA';
  } else if (divergence?.kind === 'EUPHORIA_STALL') {
    mood = 'EUPHORIA'; // already guaranteed !beatenDown
  }

  return { beatenDown, highHeat, divergence, mood };
}

export function computeTickerCrowdScore({ bullPct = null, x8 = null, msgsPerHour = null, off52 = null } = {}) {
  const _bull = fin(bullPct), _x8 = fin(x8), _mph = fin(msgsPerHour), _off52 = fin(off52);
  const beatenDown = _off52 != null && _off52 <= -22;
  const sentPart = _bull != null ? (_bull - 50) * 0.65 : 0;
  const xPart = _x8 != null ? Math.max(-22, Math.min(22, _x8 * 9)) : 0;
  const velBoost = _mph != null && _mph >= 25 ? (sentPart >= 0 ? 6 : -6) : 0;
  let score = Math.max(0, Math.min(100, Math.round(50 + sentPart + xPart + velBoost)));
  // EOSE rule: deeply beaten-down stock caps at Relief Bounce (64/100), never Extreme Euphoria
  if (beatenDown && score > 64) score = 64;
  const label = beatenDown && score >= 55 ? 'RELIEF BOUNCE / BAGHOLDER HOPE'
    : score >= 78 ? 'EXTREME EUPHORIA'
      : score >= 62 ? 'HOT / CROWDED LONG'
        : score <= 22 ? 'EXTREME PANIC'
          : score <= 38 ? 'FEAR / CAPITULATION'
            : 'NEUTRAL';
  const cls = beatenDown && score >= 55 ? 'warn' : score >= 62 ? 'pos' : score <= 38 ? 'neg' : 'mu';
  return { score, label, cls, beatenDown };
}

export function computeSignals(item, { filings = [], hasFreshNews = false, tickerSocial = null } = {}) {
  const signals = [];
  const add = (s) => { if (!signals.includes(s)) signals.push(s); };
  for (const s of item?.sources || []) add(String(s).toUpperCase());
  if (hasFreshNews || (tickerSocial?.news?.length > 0)) add('NEWS');
  if (filings.length > 0) add('SEC');
  return {
    signals,
    convergenceCount: signals.length,
    isMultiSource: signals.length >= 2,
  };
}

export function computeSmallCapRisk({ isSC, filings = [], dilNote = null, edgar = null } = {}) {
  // Two Systems hard gate: inline dilution/runway/foreign-origin risk strip belongs to Small Cap LEFT PANE ONLY!
  if (!isSC) return null;

  const chips = [];
  // 1. Cash Runway (from live SEC EDGAR dossier when loaded)
  const cash = edgar && !edgar.error ? edgar.cash : null;
  if (cash) {
    if (cash.goingConcern) {
      chips.push({ kind: 'runway', level: 'high', text: `Going Concern${cash.runwayMonths != null ? ` · ${cash.runwayMonths} mo` : ''}` });
    } else if (cash.ocfPositive) {
      chips.push({ kind: 'runway', level: 'ok', text: 'Runway CF+' });
    } else if (cash.runwayMonths != null) {
      const lvl = cash.runwayMonths < 6 ? 'high' : cash.runwayMonths < 12 ? 'warn' : 'ok';
      chips.push({ kind: 'runway', level: lvl, text: `Runway ${cash.runwayMonths} mo` });
    }
  }

  // 2. Dilution Risk (EDGAR offering ability + ATM/Baby Shelf + static sec-filings + dilMap)
  const off = edgar && !edgar.error ? edgar.offering : null;
  const dilForms = filings.filter((f) => /^(424B5|S-3|F-3|S-1|F-1|EFFECT|D)$/i.test(String(f.form || '').split('/')[0]) || (String(f.form || '').startsWith('8-K') && (f.items || []).includes('3.02')));
  if (off) {
    const bits = [];
    if (off.atmActive) bits.push('ATM');
    if (off.babyShelf) bits.push('Baby Shelf');
    else if (off.latestShelf?.effective) bits.push('Shelf');
    if (off.elocActive) bits.push('ELOC');
    if (off.raises12m > 0) bits.push(`${off.raises12m} raises/12m`);
    const lvl = off.abilityLevel === 'HIGH' || off.freqLevel === 'HIGH' ? 'high' : (off.abilityLevel === 'MODERATE' || off.freqLevel === 'MODERATE' ? 'warn' : 'ok');
    if (bits.length || off.abilityLevel === 'HIGH') {
      chips.push({ kind: 'dilution', level: lvl, text: `Dilution ${off.abilityLevel}${bits.length ? ` (${bits.slice(0, 2).join(' · ')})` : ''}` });
    }
  } else if (dilForms.length) {
    const f0 = dilForms[0];
    const lvl = /^(424B5|S-1|F-1)$/i.test(String(f0.form || '').split('/')[0]) ? 'high' : 'warn';
    chips.push({ kind: 'dilution', level: lvl, text: `SEC ${f0.form} (${String(f0.filed_date || '').slice(5)})` });
  } else if (dilNote?.short) {
    const cleanDil = String(dilNote.short).replace(/\\\$/g, '$').trim();
    const isClean = /no shelf or offering/i.test(cleanDil);
    chips.push({ kind: 'dilution', level: isClean ? 'info' : 'warn', text: `Dilution DB: ${cleanDil.slice(0, 52)}` });
  }

  // 3. Foreign Origin / FPI / VIE (live EDGAR origin OR static 20-F/6-K/F-1/F-3 SEC filing)
  const orig = edgar && !edgar.error ? edgar.origin : null;
  const fpiFiling = filings.find((f) => /^(20-F|6-K|F-1|F-3|40-F)/i.test(String(f.form || '')));
  if (orig) {
    if (orig.prcHkVieDisclosure) {
      chips.push({ kind: 'origin', level: 'high', text: `${orig.flag || '🇨🇳'} China/HK/VIE` });
    } else if (orig.suspicious || (orig.code && orig.code !== 'US' && orig.code !== '??')) {
      const lvl = (orig.flags || []).some((f) => f.level === 'high') ? 'high' : 'warn';
      chips.push({ kind: 'origin', level: lvl, text: `${orig.flag || '🌐'} ${orig.label || orig.code}${orig.isFpi ? ' (FPI)' : ''}` });
    }
  } else if (fpiFiling) {
    chips.push({ kind: 'origin', level: 'warn', text: `Foreign FPI (${fpiFiling.form})` });
  }

  return chips.length ? { chips, hasHigh: chips.some((c) => c.level === 'high') } : null;
}

export function filterSocialItems(list, filterKey, { secOnly = false } = {}) {
  let out = list;
  if (filterKey === 'EUPHORIA_TOPS') {
    out = out.filter((r) => !r.beatenDown && (r.divergence?.kind === 'EUPHORIA_STALL' || r.mood === 'EUPHORIA'));
  } else if (filterKey === 'PANIC_FLUSHES') {
    out = out.filter((r) => r.divergence?.kind === 'CAPITULATION_FLUSH' || r.mood === 'PANIC');
  } else if (filterKey === 'LONE_WOLVES') {
    out = out.filter((r) => r.pack?.kind === 'LONE_WOLF');
  } else if (filterKey === 'MULTI_SRC') {
    out = out.filter((r) => r.isMultiSource);
  }
  if (secOnly) {
    out = out.filter((r) => r.filings?.length > 0 || (r.scRisk && r.scRisk.chips.length > 0));
  }
  return out;
}

export function sortSocialItems(list, sortKey) {
  const arr = list.slice();
  const numOr = (v, fallback = -Infinity) => (fin(v) != null ? Number(v) : fallback);
  if (sortKey === 'VELOCITY') {
    arr.sort((a, b) => {
      const av = fin(a.liveVelocity) != null ? a.liveVelocity * 3 : ((fin(a.rdSurgePct) != null ? Math.min(400, Math.max(0, a.rdSurgePct)) : 0) + (fin(a.stScore) != null ? a.stScore * 12 : 0) + (fin(a.rdMentions) ?? 0) * 0.6);
      const bv = fin(b.liveVelocity) != null ? b.liveVelocity * 3 : ((fin(b.rdSurgePct) != null ? Math.min(400, Math.max(0, b.rdSurgePct)) : 0) + (fin(b.stScore) != null ? b.stScore * 12 : 0) + (fin(b.rdMentions) ?? 0) * 0.6);
      return bv - av || numOr(b.buzzScore, 0) - numOr(a.buzzScore, 0);
    });
  } else if (sortKey === 'MOVE') {
    arr.sort((a, b) => {
      const am = fin(a.d1) != null ? Math.abs(a.d1) : -1;
      const bm = fin(b.d1) != null ? Math.abs(b.d1) : -1;
      return bm - am || numOr(b.buzzScore, 0) - numOr(a.buzzScore, 0);
    });
  } else if (sortKey === 'EXTREMES') {
    const extScore = (r) => {
      const divBonus = r.divergence ? (r.divergence.confirmed ? 3.5 : 2.0) : 0;
      const wolfBonus = r.pack?.kind === 'LONE_WOLF' ? 1.5 : 0;
      const xMag = fin(r.x8) != null ? Math.abs(r.x8) : 0;
      const zMag = fin(r.z20) != null ? Math.abs(r.z20) * 0.7 : 0;
      return divBonus + wolfBonus + Math.max(xMag, zMag);
    };
    arr.sort((a, b) => extScore(b) - extScore(a) || numOr(b.buzzScore, 0) - numOr(a.buzzScore, 0));
  } else {
    // CROWD (default): buzzScore + multi-source boost
    arr.sort((a, b) => (numOr(b.buzzScore, 0) + (b.isMultiSource ? 12 : 0)) - (numOr(a.buzzScore, 0) + (a.isMultiSource ? 12 : 0)));
  }
  return arr;
}

export function buildArbLinks(ticker) {
  const sym = String(ticker || '').toUpperCase().trim();
  const q = encodeURIComponent(sym);
  return {
    x: `https://x.com/search?q=%24${q}&f=live`,
    stocktwits: `https://stocktwits.com/symbol/${q}`,
    reddit: `https://www.reddit.com/search/?q=%24${q}+OR+${q}+stock&sort=new&t=week`,
    trends: `https://trends.google.com/trends/explore?date=now%207-d&geo=US&q=${q}%20stock`,
    openinsider: `http://openinsider.com/search?q=${q}`,
    sec: `https://www.sec.gov/edgar/search/#/q=${q}`,
  };
}

// ---------- API & UI ----------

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
    const path = action === 'social-pulse' ? '/api/social-pulse' : action === 'edgar' ? '/api/edgar-dossier' : '/api/social-ticker';
    const r = await fetch(`${LOCAL_API_BASE}${path}${qs ? '?' + qs : ''}`, { cache: 'no-store' });
    if (r.ok) return await r.json();
  }
  throw new Error('Social pulse feed unavailable');
}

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
#view-social .tabular { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; }
#view-social .pos { color: #5ea87e !important; }
#view-social .neg { color: #c46b72 !important; }
#view-social .warn { color: #c9b56c !important; }
#view-social .ema-c { color: var(--ema-gold) !important; }
#view-social .bb-c { color: var(--bb-purple-hi) !important; }
#view-social .mu { color: #9aa1a9; }
#view-social .mu2 { color: #8d949e; }

#view-social .soc-shell {
  width: 100%; padding: 8px 10px 18px; display: flex; flex-direction: column; gap: 8px;
}
#view-social .soc-panel { background: #101318; border: 1px solid #242933; border-radius: 5px; padding: 9px 11px; }
#view-social .soc-sub { background: #14171c; border: 1px solid #22262f; border-radius: 4px; padding: 7px 9px; }
#view-social .soc-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 7px; }
#view-social .soc-hd .tt { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #e6e8ec; }
#view-social .soc-hd .sr { font-size: 11px; color: #8d949e; }

#view-social .soc-bar {
  display: flex; flex-direction: column; gap: 7px; padding: 8px 11px;
}
#view-social .soc-bar-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
}
#view-social .soc-ctl-grp { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
#view-social .soc-ctl-lbl { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #7e8691; margin-right: 3px; }
#view-social .soc-in {
  background: #15181e; border: 1px solid #2c313a; color: #fff; border-radius: 3px;
  padding: 4px 8px; font-size: 12px; outline: none; width: 155px; text-transform: uppercase;
}
#view-social .soc-in:focus { border-color: var(--ema-gold); }
#view-social .soc-chip {
  all: unset; cursor: pointer; background: #15181e; border: 1px solid #2a303a; color: #cfd3d8;
  border-radius: 3px; padding: 3px 8px; font-size: 11px; font-weight: 500; white-space: nowrap;
  transition: border-color 0.1s, background 0.1s, color 0.1s;
}
#view-social .soc-chip:hover { border-color: #4f5765; color: #fff; }
#view-social .soc-chip.on { background: #222731; border-color: var(--ema-gold); color: #fff; font-weight: 600; }
#view-social .soc-chip.on-neg { background: rgba(196,107,114,0.16); border-color: #c46b72; color: #f0b0b5; font-weight: 600; }
#view-social .soc-chip.on-pos { background: rgba(94,168,126,0.16); border-color: #5ea87e; color: #9ad4b2; font-weight: 600; }

#view-social .soc-tag {
  display: inline-block; font-size: 9.5px; font-weight: 700; padding: 1px 4px; border-radius: 2px;
  border: 1px solid #2e343e; background: #1b1f26; color: #aeb5bf; vertical-align: middle; margin-left: 3px;
  letter-spacing: 0.02em; line-height: 1.35;
}
#view-social .soc-tag.st { background: rgba(94,168,126,0.11); border-color: rgba(94,168,126,0.36); color: #6eb88d; }
#view-social .soc-tag.rd { background: rgba(201,140,50,0.13); border-color: rgba(201,140,50,0.4); color: #d89b44; }
#view-social .soc-tag.yh { background: rgba(113,30,127,0.16); border-color: rgba(113,30,127,0.48); color: #b566c4; }
#view-social .soc-tag.news { background: rgba(90,145,210,0.13); border-color: rgba(90,145,210,0.38); color: #82b4ec; }
#view-social .soc-tag.sec { background: #1d1b15; border-color: #5a4f2a; color: #d6c072; }
#view-social .soc-tag.multi { background: rgba(201,140,50,0.2); border-color: var(--ema-gold); color: #f0be6b; }
#view-social .soc-tag.wolf { background: rgba(201,140,50,0.16); border-color: #c98c32; color: #f3c16d; }
#view-social .soc-tag.pack { background: rgba(88,130,195,0.15); border-color: #4d79bd; color: #8cb8f5; }
#view-social .soc-tag.stall { background: rgba(224,122,74,0.18); border-color: #d97848; color: #f2a279; }
#view-social .soc-tag.flush { background: rgba(196,107,114,0.22); border-color: #d66e77; color: #f29ca4; }
#view-social .soc-tag.euph { background: rgba(94,168,126,0.13); border-color: rgba(94,168,126,0.38); color: #5ea87e; }
#view-social .soc-tag.bounce { background: rgba(201,181,108,0.12); border-color: rgba(201,181,108,0.38); color: #c9b56c; }
#view-social .soc-tag.panic { background: rgba(196,107,114,0.15); border-color: rgba(196,107,114,0.44); color: #d87a82; }

#view-social .soc-meters { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
#view-social .soc-track {
  position: relative; height: 9px; border-radius: 2px; margin: 6px 0 4px;
  background: linear-gradient(90deg, #b85660 0%, #7d4c53 24%, #2c313b 50%, #3d6d56 76%, #4da374 100%);
  border: 1px solid #2a303b;
}
#view-social .soc-needle {
  position: absolute; top: -4px; width: 3px; height: 15px; border-radius: 1px;
  background: #ffffff; box-shadow: 0 0 6px rgba(255,255,255,0.6); transform: translateX(-50%);
}
#view-social .soc-scale { display: flex; justify-content: space-between; font-size: 9.5px; color: #8d949e; text-transform: uppercase; letter-spacing: 0.03em; }
@media (max-width: 1050px) { #view-social .soc-meters { grid-template-columns: 1fr; } }

/* Macro Mania & Panic Strip */
#view-social .soc-macro { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
#view-social .soc-news-item {
  display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
  padding: 4px 0; border-top: 1px solid #1c212a; font-size: 11.5px;
}
#view-social .soc-news-item:first-child { border-top: 0; padding-top: 0; }
#view-social .soc-link { color: #d4dae2; text-decoration: none; }
#view-social .soc-link:hover { color: #fff; text-decoration: underline; }

/* 50/50 Dual-Pane Split (Left = Small Cap | Right = Mid & Large Cap) */
#view-social .soc-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 9px; align-items: start; }
#view-social .soc-list { display: flex; flex-direction: column; gap: 5px; max-height: calc(100vh - 265px); min-height: 420px; overflow: auto; padding-right: 2px; }
#view-social .soc-row {
  background: #13171d; border: 1px solid #20252e; border-radius: 4px; padding: 7px 9px;
  cursor: pointer; transition: border-color 0.12s, background 0.12s;
}
#view-social .soc-row:hover { border-color: #4b525e; background: #171c24; }
#view-social .soc-row.hot { border-left: 2px solid var(--ema-gold); }
#view-social .soc-row.stall-row { border-left: 2px solid #d97848; }
#view-social .soc-row.panic-row { border-left: 2px solid #c46b72; }
#view-social .soc-row-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
#view-social .soc-row-mid { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 4px; font-size: 11px; color: #9aa1a9; flex-wrap: wrap; }
#view-social .soc-summary { margin-top: 5px; padding-top: 5px; border-top: 1px solid #1d222b; font-size: 11px; color: #aeb5bf; line-height: 1.38; }

/* Inline Small Cap Risk Strip (Left Pane ONLY) */
#view-social .soc-sc-risk {
  display: flex; align-items: center; gap: 5px; flex-wrap: wrap;
  margin-top: 5px; padding: 4px 6px; background: #101318; border: 1px solid #232833; border-radius: 3px;
  font-size: 10.5px;
}
#view-social .soc-risk-item { padding: 1px 5px; border-radius: 2px; border: 1px solid #2c313b; background: #171b22; color: #c8cfd8; font-weight: 600; }
#view-social .soc-risk-item.high { background: rgba(196,107,114,0.16); border-color: rgba(196,107,114,0.48); color: #eba0a6; }
#view-social .soc-risk-item.warn { background: rgba(201,181,108,0.12); border-color: rgba(201,181,108,0.4); color: #dfd086; }
#view-social .soc-risk-item.ok { background: rgba(94,168,126,0.11); border-color: rgba(94,168,126,0.34); color: #7ac498; }
#view-social .soc-risk-item.info { background: rgba(120,145,175,0.1); border-color: rgba(120,145,175,0.3); color: #9eb3ca; }

/* 1-Click Social Arb Launchpad (Row + Drawer) */
#view-social .soc-launch {
  display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;
  margin-top: 6px; padding-top: 5px; border-top: 1px solid #1b2029;
}
#view-social .soc-lgrp { display: flex; align-items: center; gap: 3px; flex-wrap: wrap; }
#view-social .soc-lbtn {
  all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center;
  padding: 2px 5px; font-size: 10px; font-weight: 600; color: #9ea6b2;
  background: #101318; border: 1px solid #252b35; border-radius: 2px; text-decoration: none;
  white-space: nowrap; transition: border-color 0.1s, color 0.1s;
}
#view-social .soc-lbtn:hover { border-color: #545e6e; color: #fff; }
#view-social .soc-lbtn.act { color: #d6dbe2; border-color: #323a47; background: #161b23; }
#view-social .soc-lbtn.act:hover { border-color: var(--ema-gold); color: #fff; }

/* Pop-Up Crowd Sentiment + Chart Modal */
#view-social .soc-mbg {
  position: fixed; inset: 0; z-index: 95; background: rgba(4,6,9,0.82);
  display: flex; align-items: center; justify-content: center; padding: 14px;
}
#view-social .soc-mbg[hidden] { display: none; }
#view-social .soc-modal {
  width: min(1260px, 97vw); height: min(780px, 91vh); display: flex; flex-direction: column;
  background: #0f1217; border: 1px solid #343c48; border-radius: 5px;
  box-shadow: 0 24px 64px rgba(0,0,0,0.85); overflow: hidden;
}
#view-social .soc-mhd {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 9px 13px; background: #141820; border-bottom: 1px solid #242a34; flex: 0 0 auto;
}
#view-social .soc-mbody {
  display: grid; grid-template-columns: minmax(0, 1.35fr) 430px; flex: 1 1 0; min-height: 0; overflow: hidden;
}
#view-social .soc-mchart { position: relative; background: #000; min-height: 300px; border-right: 1px solid #222731; }
#view-social .soc-mchart .chart-line-sma200 { display: none; }
#view-social .soc-mside { overflow: auto; padding: 11px 12px; display: flex; flex-direction: column; gap: 9px; font-size: 12px; }
#view-social .soc-meter { height: 7px; border-radius: 2px; background: #242933; overflow: hidden; display: flex; margin: 5px 0; }
#view-social .soc-meter-b { background: #5ea87e; }
#view-social .soc-meter-r { background: #c46b72; }
#view-social .soc-flag { padding: 6px 8px; border-radius: 3px; font-size: 11px; margin-bottom: 4px; line-height: 1.35; }
#view-social .soc-flag.high { background: rgba(196,107,114,0.16); border: 1px solid rgba(196,107,114,0.48); color: #e29197; }
#view-social .soc-flag.warn { background: rgba(201,181,108,0.12); border: 1px solid rgba(201,181,108,0.42); color: #d9c578; }
#view-social .soc-flag.info { background: rgba(140,162,190,0.12); border: 1px solid rgba(140,162,190,0.34); color: #a7b8cc; }
#view-social .soc-post { padding: 6px 8px; background: #14171c; border: 1px solid #20252e; border-radius: 3px; margin-bottom: 5px; }
#view-social .soc-post-hd { display: flex; justify-content: space-between; font-size: 10.5px; color: #8d949e; margin-bottom: 3px; }
#view-social .soc-post-bd { font-size: 11.5px; color: #d5dbe2; line-height: 1.4; word-break: break-word; }
#view-social .soc-drawer-links { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
#view-social .soc-drawer-links .soc-lbtn { justify-content: center; padding: 4px 6px; font-size: 10.5px; }

@media (max-width: 1120px) {
  #view-social .soc-split, #view-social .soc-macro, #view-social .soc-mbody { grid-template-columns: 1fr; }
  #view-social .soc-list { max-height: none; }
}
@media (max-width: 640px) {
  #view-social .soc-shell { padding: 6px; }
  #view-social .soc-in { width: 130px; }
  #view-social .soc-drawer-links { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`;

if (hasDom) {
  const S = {
    mounted: false,
    loading: false,
    pulse: null,
    mrBy: new Map(),
    enrichBy: new Map(),
    dilMap: {},
    secBy: new Map(),
    nowBy: new Map(),
    newsFreshBy: new Map(),
    sectorLookup: null,
    filter: 'ALL',
    sort: 'CROWD',
    scSecOnly: false,
    modalSym: null,
    modalTf: 'D',
    tickerCache: new Map(),
    tickerPending: new Set(),
    edgarCache: new Map(),
    edgarPending: new Set(),
    scPrefetchStarted: false,
  };

  async function loadContextFeeds() {
    const get = (p) => fetch(p, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [mr, enrich, sec, bg, themes, nowStretch, headlines] = await Promise.all([
      get('./data/mrmap.json'),
      get('./data/watchlist-enrich.json'),
      get('./data/sec-filings.json'),
      get('./data/breadth-groups.json'),
      get('./data/themes-matrix.json'),
      get('./data/now-stretch.json'),
      get('./data/headlines-index.json'),
    ]);

    if (mr?.cols && mr?.rows) {
      const cols = mr.cols;
      const bk = mr.buckets || ['MICRO', 'SMALL', 'MID', 'LARGE'];
      const sectors = Array.isArray(mr.sectors) ? mr.sectors : [];
      const industries = Array.isArray(mr.industries) ? mr.industries : [];
      for (const r of mr.rows) {
        const o = {};
        cols.forEach((c, i) => { o[c] = r[i]; });
        o.bkt = bk[o.bkt] ?? String(o.bkt);
        o.secName = sectors[o.sec] ?? null;
        o.indName = industries[o.ind] ?? null;
        S.mrBy.set(String(o.t).toUpperCase(), o);
      }
    }
    for (const r of enrich?.rows || []) {
      if (r?.t) S.enrichBy.set(String(r.t).toUpperCase(), r);
    }
    S.dilMap = enrich?.dilMap || {};
    for (const r of sec?.rows || []) {
      const t = String(r?.ticker || '').toUpperCase();
      if (!t) continue;
      if (!S.secBy.has(t)) S.secBy.set(t, []);
      S.secBy.get(t).push(r);
    }
    for (const r of nowStretch?.rows || []) {
      if (r?.t) S.nowBy.set(String(r.t).toUpperCase(), r);
    }
    for (const r of headlines?.rows || []) {
      const t = String(r?.ticker || '').toUpperCase();
      if (!t) continue;
      const age = fin(r.newest_non_ad_age_days) ?? fin(r.newest_age_days);
      if (age != null && age <= 0.5 && (r.n_items || 0) > 0) S.newsFreshBy.set(t, age);
    }
    S.sectorLookup = buildSectorLookup({ mrmapBy: S.mrBy, breadthGroups: bg, themesMatrix: themes });
  }

  function ensureEdgarForSC(sym, capM, price) {
    if (!sym || S.edgarCache.has(sym) || S.edgarPending.has(sym)) return;
    S.edgarPending.add(sym);
    const qs = `ticker=${encodeURIComponent(sym)}${capM != null ? `&capM=${encodeURIComponent(capM)}` : ''}${price != null ? `&price=${encodeURIComponent(price)}` : ''}`;
    fetchDossierApi('edgar', qs)
      .then((j) => {
        S.edgarCache.set(sym, j);
        if (S.modalSym) {
          if (S.modalSym === sym) paintModalSide();
        } else {
          paint();
        }
      })
      .catch((e) => {
        S.edgarCache.set(sym, { ticker: sym, error: String(e?.message || e) });
      })
      .finally(() => {
        S.edgarPending.delete(sym);
      });
  }

  function prefetchTopSmallCapEdgar(scList) {
    if (S.scPrefetchStarted || !scList.length) return;
    S.scPrefetchStarted = true;
    // Gently warm up to 4 top Small Cap tickers spaced politely for SEC EDGAR
    const targets = scList.filter((r) => !S.edgarCache.has(r.t)).slice(0, 4);
    targets.forEach((r, idx) => {
      setTimeout(() => {
        if (S.mounted) ensureEdgarForSC(r.t, r.capM, r.c);
      }, 350 * (idx + 1));
    });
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

  function enrichItems() {
    const raw = S.pulse?.items || [];
    const out = [];
    for (const item of raw) {
      const sym = String(item.t || '').toUpperCase();
      const mr = S.mrBy.get(sym);
      const en = S.enrichBy.get(sym);
      const ns = S.nowBy.get(sym);
      const filings = S.secBy.get(sym) || [];
      const dilNote = S.dilMap?.[sym] || null;
      const liveSoc = S.tickerCache.get(sym) || null;
      const liveSt = liveSoc && !liveSoc.error ? liveSoc.stocktwits : null;

      const capM = fin(en?.capM) ?? fin(mr?.cap) ?? fin(item.capM);
      const bkt = en?.bkt || mr?.bkt || null;
      const nameStr = item.name || mr?.name || en?.name || '';
      const isEtf = ETF_TICKERS.has(sym) || ETF_NAME_RE.test(nameStr);
      const isKnownLarge = LARGE_NON_R3000.has(sym);

      if (REDDIT_NOISE_SYMS.has(sym) && item.sources.length === 1 && item.sources[0] === 'RD' && !mr && !en && sym !== 'TOP') {
        continue;
      }

      let isSC = false;
      if (isEtf || isKnownLarge) isSC = false;
      else if (capM != null) isSC = capM < 2000;
      else if (bkt === 'MICRO' || bkt === 'SMALL') isSC = true;
      else if (bkt === 'MID' || bkt === 'LARGE') isSC = false;
      else {
        isSC = (item.stRank != null && (item.stWatchers == null || item.stWatchers < 50000))
          || (item.stRank == null && item.yhRank == null && (item.rdMentions || 0) < 25);
      }

      const c = fin(ns?.p) ?? fin(en?.c) ?? fin(mr?.c);
      const d1 = fin(ns?.chg) ?? fin(en?.d1) ?? fin(mr?.d1);
      const d5 = fin(ns?.d5) ?? fin(en?.d5) ?? fin(mr?.d5);
      const x8 = fin(ns?.x8) ?? fin(en?.x8) ?? fin(mr?.x);
      const e8p = fin(ns?.e8p) ?? fin(en?.e8p) ?? fin(mr?.e8p);
      const z20 = fin(ns?.z20) ?? fin(mr?.z20);
      const bbOut = fin(en?.bbOut);
      const h52 = fin(mr?.h52) ?? fin(en?.h52);
      const off52 = c != null && h52 != null && h52 > 0 ? ((c / h52) - 1) * 100 : null;

      // Intraday HOD & momentum from now-stretch RTH session when available
      const rthH = fin(ns?.ses?.rth?.h);
      const rthO = fin(ns?.ses?.rth?.o);
      const offHodPct = c != null && rthH != null && rthH > 0 ? ((c / rthH) - 1) * 100 : null;
      const intradayChg = c != null && rthO != null && rthO > 0 ? ((c / rthO) - 1) * 100 : null;

      const hasFreshNews = S.newsFreshBy.has(sym) || Boolean(en?.headline) || Boolean(ns?.news?.length);
      const sigInfo = computeSignals(item, { filings, hasFreshNews, tickerSocial: liveSoc });

      const bench = S.sectorLookup ? S.sectorLookup.resolve(sym, {
        secName: mr?.secName || null,
        indName: mr?.indName || null,
        itemSector: item.sector || null,
      }) : null;
      const pack = classifyPackRegime(d1, bench);

      const divRes = classifyDivergence({
        d1,
        d5,
        x8,
        e8p,
        z20,
        bbOut,
        off52,
        offHodPct,
        intradayChg,
        buzzScore: item.buzzScore,
        sourcesCount: sigInfo.convergenceCount,
        stRank: item.stRank,
        bullPct: liveSt?.bullPct ?? null,
        msgsPerHour: liveSt?.msgsPerHour ?? null,
        tagged: liveSt?.tagged ?? null,
      });

      const edgar = isSC ? (S.edgarCache.get(sym) || null) : null;
      const scRisk = computeSmallCapRisk({ isSC, filings, dilNote, edgar });

      out.push({
        ...item,
        t: sym,
        name: nameStr,
        capM,
        bkt,
        isEtf,
        isSC,
        c,
        d1,
        d5,
        x8,
        e8p,
        z20,
        bbOut,
        h52,
        off52,
        offHodPct,
        intradayChg,
        beatenDown: divRes.beatenDown,
        mood: divRes.mood,
        divergence: divRes.divergence,
        bench,
        pack,
        filings,
        dilNote,
        scRisk,
        signals: sigInfo.signals,
        convergenceCount: sigInfo.convergenceCount,
        isMultiSource: sigInfo.isMultiSource,
        liveBullPct: liveSt?.bullPct ?? null,
        liveVelocity: liveSt?.msgsPerHour ?? null,
      });
    }
    return out;
  }

  function bookMeter(list) {
    const withX = list.filter((r) => r.x8 != null);
    const euphN = list.filter((r) => r.mood === 'EUPHORIA').length;
    const bounceN = list.filter((r) => r.mood === 'BOUNCE').length;
    const panicN = list.filter((r) => r.mood === 'PANIC').length;
    const stallN = list.filter((r) => r.divergence?.kind === 'EUPHORIA_STALL').length;
    const flushN = list.filter((r) => r.divergence?.kind === 'CAPITULATION_FLUSH').length;
    const wolfN = list.filter((r) => r.pack?.kind === 'LONE_WOLF').length;
    const multiN = list.filter((r) => r.isMultiSource).length;
    const xs = withX.map((r) => r.x8).sort((a, b) => a - b);
    const medX = xs.length ? xs[Math.floor(xs.length / 2)] : 0;
    const tot = Math.max(1, list.length);
    const netMood = (euphN - panicN) / tot;
    const raw = 50 + (medX * 14) + (netMood * 38) + Math.min(8, multiN * 1.1) * (medX >= 0 ? 1 : -1);
    const score = Math.max(0, Math.min(100, Math.round(raw)));
    const label = score >= 78 ? 'EXTREME EUPHORIA' : score >= 62 ? 'HOT / STRETCHED' : score <= 22 ? 'EXTREME PANIC' : score <= 38 ? 'FEAR / WASHOUT' : 'BALANCED / NEUTRAL';
    const cls = score >= 62 ? 'pos' : score <= 38 ? 'neg' : 'warn';
    return { score, label, cls, medX, euphN, bounceN, panicN, stallN, flushN, wolfN, multiN, n: list.length };
  }

  function renderMeterCard(title, m) {
    return `<div class="soc-panel">
      <div class="soc-hd" style="margin-bottom:2px">
        <span class="tt">${title}</span>
        <span class="tabular ${m.cls}" style="font-size:12.5px;font-weight:700">${m.score} / 100 · ${m.label}</span>
      </div>
      <div class="soc-track"><div class="soc-needle" style="left:${m.score}%"></div></div>
      <div class="soc-scale"><span>0 · Extreme Panic</span><span>50 · Neutral</span><span>100 · Extreme Euphoria</span></div>
      <div class="tabular" style="display:flex;gap:11px;flex-wrap:wrap;font-size:10.5px;color:#9aa1a9;margin-top:6px">
        <span>Med 8EMA: <b class="ema-c">${sg(m.medX, 2, '×')}</b></span>
        <span>Euph: <b class="pos">${m.euphN}</b></span>
        <span>Stall: <b style="color:#f2a279">${m.stallN}</b></span>
        <span>Bounce: <b class="warn">${m.bounceN}</b></span>
        <span>Flush: <b class="neg">${m.flushN}</b></span>
        <span>Lone Wolf: <b class="ema-c">${m.wolfN}</b></span>
        <span>Multi-Src: <b style="color:#fff">${m.multiN}</b></span>
      </div>
    </div>`;
  }

  function renderRow(r) {
    const srcTags = r.signals.map((s) => `<span class="soc-tag ${s.toLowerCase()}">${esc(s)}</span>`).join('');
    const multiTag = r.isMultiSource ? `<span class="soc-tag multi" title="Signal convergence across ${r.convergenceCount} sources (${r.signals.join(' + ')})">MULTI-SRC</span>` : '';
    const etfTag = r.isEtf ? `<span class="soc-tag">ETF</span>` : '';

    const packTag = r.pack?.kind === 'LONE_WOLF'
      ? `<span class="soc-tag wolf" title="${esc(r.pack.note)}">LONE WOLF</span>`
      : r.pack?.kind === 'SECTOR_PACK'
        ? `<span class="soc-tag pack" title="${esc(r.pack.note)}">SECTOR PACK</span>`
        : '';

    const divTag = r.divergence?.kind === 'EUPHORIA_STALL'
      ? `<span class="soc-tag stall" title="${esc(r.divergence.reason)}">EUPHORIA STALL</span>`
      : r.divergence?.kind === 'CAPITULATION_FLUSH'
        ? `<span class="soc-tag flush" title="${esc(r.divergence.reason)}">CAPITULATION FLUSH</span>`
        : '';

    const moodTag = !divTag
      ? (r.mood === 'EUPHORIA' ? `<span class="soc-tag euph">EUPHORIA</span>`
        : r.mood === 'BOUNCE' ? `<span class="soc-tag bounce" title="${r.off52 != null ? `${r.off52.toFixed(0)}% off 52-wk high — beaten-down relief bounce` : 'Beaten down'}">RELIEF BOUNCE</span>`
          : r.mood === 'PANIC' ? `<span class="soc-tag panic">PANIC</span>` : '')
      : '';

    const buzzBits = [];
    if (r.stRank != null) buzzBits.push(`ST #${r.stRank}${r.stWatchers ? ` (${numK(r.stWatchers)}w)` : ''}`);
    if (r.rdMentions != null) {
      const surge = r.rdSurgePct != null ? (r.rdSurgePct >= 999 ? 'NEW' : `${r.rdSurgePct > 0 ? '+' : ''}${r.rdSurgePct}%`) : '';
      buzzBits.push(`RD ${r.rdMentions}${surge ? ` (${surge})` : ''}`);
    }
    if (r.yhRank != null) buzzBits.push(`YH #${r.yhRank}`);
    if (r.liveBullPct != null) buzzBits.push(`ST ${r.liveBullPct}% Bull${r.liveVelocity != null ? ` · ${r.liveVelocity} msgs/hr` : ''}`);
    if (r.pack) buzzBits.push(`${r.pack.label.slice(0, 22)} ${sg(r.pack.groupD1, 1)}`);
    if (r.offHodPct != null && r.offHodPct <= -3) buzzBits.push(`${r.offHodPct.toFixed(1)}% off HOD`);
    if (r.off52 != null && r.off52 <= -22) buzzBits.push(`${r.off52.toFixed(0)}% off 52wH`);

    // Inline Small Cap Risk Strip — STRICTLY LEFT PANE ONLY (r.isSC)
    const scRiskHtml = r.isSC && r.scRisk?.chips?.length
      ? `<div class="soc-sc-risk tabular">
          <span class="mu2" style="font-size:9.5px;font-weight:700;text-transform:uppercase">SC Risk:</span>
          ${r.scRisk.chips.map((ch) => `<span class="soc-risk-item ${esc(ch.level)}">${esc(ch.text)}</span>`).join('')}
        </div>`
      : '';

    const links = buildArbLinks(r.t);
    const launchHtml = `<div class="soc-launch">
      <div class="soc-lgrp">
        <a class="soc-lbtn" href="${links.x}" target="_blank" rel="noopener noreferrer" title="X ($${esc(r.t)}) live search">X</a>
        <a class="soc-lbtn" href="${links.stocktwits}" target="_blank" rel="noopener noreferrer" title="StockTwits stream">ST</a>
        <a class="soc-lbtn" href="${links.reddit}" target="_blank" rel="noopener noreferrer" title="Reddit 7d search">RD</a>
        <a class="soc-lbtn" href="${links.trends}" target="_blank" rel="noopener noreferrer" title="Google Trends 7d">Trends</a>
        <a class="soc-lbtn" href="${links.openinsider}" target="_blank" rel="noopener noreferrer" title="OpenInsider filings">Insider</a>
        <a class="soc-lbtn" href="${links.sec}" target="_blank" rel="noopener noreferrer" title="SEC EDGAR full-text">SEC</a>
      </div>
      <div class="soc-lgrp">
        <button type="button" class="soc-lbtn act" data-soc-open-tf="2m" data-soc-sym-btn="${esc(r.t)}" title="Open 2-min TradingView chart modal">2m Chart</button>
        <button type="button" class="soc-lbtn act" data-soc-open-tf="D" data-soc-sym-btn="${esc(r.t)}" title="Open Daily TradingView chart modal">D Chart</button>
        <button type="button" class="soc-lbtn act" data-soc-wl="${esc(r.t)}" title="Inspect ${esc(r.t)} in Watchlist tab">Inspect in Watchlist →</button>
      </div>
    </div>`;

    const rowCls = r.divergence?.kind === 'CAPITULATION_FLUSH' || r.mood === 'PANIC'
      ? 'panic-row'
      : r.divergence?.kind === 'EUPHORIA_STALL'
        ? 'stall-row'
        : (r.pack?.kind === 'LONE_WOLF' || r.mood === 'EUPHORIA' || r.isMultiSource ? 'hot' : '');

    return `<div class="soc-row ${rowCls}" data-soc-sym="${esc(r.t)}">
      <div class="soc-row-top">
        <div style="min-width:0">
          <b style="color:#fff;font-size:13.5px" class="tabular">${esc(r.t)}</b>${etfTag}${srcTags}${multiTag}${packTag}${divTag}${moodTag}
          <span class="mu2" style="font-size:11px;margin-left:5px">${esc((r.name || '').slice(0, 28))}${r.capM != null ? ' · ' + capf(r.capM) : ''}</span>
        </div>
        <div class="tabular" style="text-align:right;white-space:nowrap;font-size:12px">
          ${r.x8 != null ? `<b class="ema-c" style="margin-right:6px" title="8EMA x ATR">${sg(r.x8, 2, '×')}</b>` : ''}
          ${r.d1 != null ? `<span class="${ud(r.d1)}" style="font-weight:700">${sg(r.d1, 1)}</span>` : ''}
          ${r.d5 != null ? `<span class="mu2" style="font-size:10.5px;margin-left:5px">5d <b class="${ud(r.d5)}">${sg(r.d5, 1)}</b></span>` : ''}
        </div>
      </div>
      <div class="soc-row-mid tabular">
        <span>${esc(buzzBits.join(' · '))}</span>
        <span class="mu2">${r.c != null ? px(r.c) : ''}</span>
      </div>
      ${scRiskHtml}
      ${r.stSummary ? `<div class="soc-summary">${esc(r.stSummary)}</div>` : ''}
      ${launchHtml}
    </div>`;
  }

  function paint() {
    const root = document.getElementById('socialRoot');
    if (!root) return;
    if (S.loading && !S.pulse) {
      root.innerHTML = `<div class="soc-shell"><div class="soc-panel mu">Pulling live StockTwits, Reddit (200), Yahoo Trending (25), Breadth/Groups &amp; SEC context…</div></div>`;
      return;
    }
    if (S.pulse?.error) {
      root.innerHTML = `<div class="soc-shell"><div class="soc-panel neg">${esc(S.pulse.error)}</div></div>`;
      return;
    }

    const all = enrichItems();
    const scAll = all.filter((r) => r.isSC);
    const mlAll = all.filter((r) => !r.isSC);
    prefetchTopSmallCapEdgar(scAll);

    // Header filter badge counts across full universe
    const cntAll = all.length;
    const cntEuph = filterSocialItems(all, 'EUPHORIA_TOPS').length;
    const cntPanic = filterSocialItems(all, 'PANIC_FLUSHES').length;
    const cntWolf = filterSocialItems(all, 'LONE_WOLVES').length;
    const cntMulti = filterSocialItems(all, 'MULTI_SRC').length;

    const scList = sortSocialItems(filterSocialItems(scAll, S.filter, { secOnly: S.scSecOnly }), S.sort);
    const mlList = sortSocialItems(filterSocialItems(mlAll, S.filter), S.sort);
    const multi = sortSocialItems(all.filter((r) => r.isMultiSource), 'CROWD').slice(0, 12);

    const maniaNews = S.pulse?.macroRadar?.mania || S.pulse?.macro?.euphoria || [];
    const panicNews = S.pulse?.macroRadar?.panic || S.pulse?.macro?.panic || [];

    const scMeter = bookMeter(scAll);
    const mlMeter = bookMeter(mlAll);

    root.innerHTML = `<div class="soc-shell">
      <div class="soc-panel soc-bar">
        <div class="soc-bar-row">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <b style="color:#fff;font-size:13px;letter-spacing:0.03em">SOCIAL V1.2 · ARBITRAGE POWER-UP</b>
            <span class="mu2 tabular" style="font-size:11px">ST (${S.pulse?.counts?.stocktwits ?? 0}) · RD (${S.pulse?.counts?.reddit ?? 0}) · YH (${S.pulse?.counts?.yahoo ?? 0}) · Updated ${esc(mtClock(S.pulse?.asof))}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <input id="socSearch" class="soc-in tabular" placeholder="Check ticker (EOSE, NVDA…)" maxlength="10" autocomplete="off" spellcheck="false">
            <button type="button" class="soc-chip" id="socCheckBtn">Check Crowd</button>
            <button type="button" class="soc-chip" id="socRefreshBtn">${S.loading ? 'Refreshing…' : '↻ Refresh Live'}</button>
          </div>
        </div>
        <div class="soc-bar-row" style="padding-top:6px;border-top:1px solid #1d222b">
          <div class="soc-ctl-grp tabular">
            <span class="soc-ctl-lbl">Filter:</span>
            <button type="button" class="soc-chip ${S.filter === 'ALL' ? 'on' : ''}" data-soc-filter="ALL">All (${cntAll})</button>
            <button type="button" class="soc-chip ${S.filter === 'EUPHORIA_TOPS' ? 'on-pos' : ''}" data-soc-filter="EUPHORIA_TOPS">Euphoria Tops (${cntEuph})</button>
            <button type="button" class="soc-chip ${S.filter === 'PANIC_FLUSHES' ? 'on-neg' : ''}" data-soc-filter="PANIC_FLUSHES">Panic Flushes (${cntPanic})</button>
            <button type="button" class="soc-chip ${S.filter === 'LONE_WOLVES' ? 'on' : ''}" data-soc-filter="LONE_WOLVES">Lone Wolves (${cntWolf})</button>
            <button type="button" class="soc-chip ${S.filter === 'MULTI_SRC' ? 'on' : ''}" data-soc-filter="MULTI_SRC">Multi-Source (${cntMulti})</button>
          </div>
          <div class="soc-ctl-grp">
            <span class="soc-ctl-lbl">Sort:</span>
            <button type="button" class="soc-chip ${S.sort === 'CROWD' ? 'on' : ''}" data-soc-sort="CROWD">Crowd Score</button>
            <button type="button" class="soc-chip ${S.sort === 'VELOCITY' ? 'on' : ''}" data-soc-sort="VELOCITY">Velocity</button>
            <button type="button" class="soc-chip ${S.sort === 'MOVE' ? 'on' : ''}" data-soc-sort="MOVE">% Move</button>
            <button type="button" class="soc-chip ${S.sort === 'EXTREMES' ? 'on' : ''}" data-soc-sort="EXTREMES">Extremes</button>
          </div>
        </div>
      </div>

      <div class="soc-meters">
        ${renderMeterCard('Small Cap Crowd Meter (SC < $2B)', scMeter)}
        ${renderMeterCard('Mid & Large Cap Crowd Meter (ML/LC ≥ $2B)', mlMeter)}
      </div>

      ${multi.length ? `<div class="soc-panel" style="padding:7px 10px;display:flex;align-items:center;gap:5px;flex-wrap:wrap">
        <span class="tt ema-c" style="font-size:10px;font-weight:700;text-transform:uppercase;margin-right:3px">Multi-Source Convergence (≥2 Signals):</span>
        ${multi.map((m) => `<button type="button" class="soc-chip tabular" data-soc-sym="${esc(m.t)}"><b>${esc(m.t)}</b> <span class="mu2">${m.signals.join('+')}</span>${m.x8 != null ? ` <span class="ema-c">${sg(m.x8, 1, '×')}</span>` : ''}${m.pack?.kind === 'LONE_WOLF' ? ` <span class="warn">LW</span>` : ''}</button>`).join('')}
      </div>` : ''}

      <div class="soc-macro">
        <div class="soc-panel">
          <div class="soc-hd"><span class="tt pos">Crowd Euphoria, Mania &amp; Squeeze Radar</span><span class="sr">Live Google News · Topping fuel</span></div>
          ${maniaNews.slice(0, 4).map((n) => `<div class="soc-news-item"><a class="soc-link" href="${esc(n.link || n.url || '#')}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><span class="mu2" style="white-space:nowrap;font-size:10.5px">${esc(n.source)}</span></div>`).join('') || '<span class="mu2">No mania headlines right now.</span>'}
        </div>
        <div class="soc-panel">
          <div class="soc-hd"><span class="tt neg">Retail Panic &amp; Capitulation Radar</span><span class="sr">Live Google News · Bounce fuel</span></div>
          ${panicNews.slice(0, 4).map((n) => `<div class="soc-news-item"><a class="soc-link" href="${esc(n.link || n.url || '#')}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><span class="mu2" style="white-space:nowrap;font-size:10.5px">${esc(n.source)}</span></div>`).join('') || '<span class="mu2">No panic headlines right now.</span>'}
        </div>
      </div>

      <div class="soc-split">
        <section class="soc-panel">
          <div class="soc-hd">
            <span class="tt ema-c">Small Cap (SC &lt; $2B) · Promo, Dilution &amp; Panic (${scList.length}/${scAll.length})</span>
            <div style="display:flex;gap:4px;align-items:center">
              <button type="button" class="soc-chip ${S.scSecOnly ? 'on' : ''}" id="socScRiskToggle" title="Show only Small Caps with SEC / Dilution / Foreign Origin flags">SC Risk / SEC Only</button>
            </div>
          </div>
          <div class="soc-list">
            ${scList.slice(0, 60).map(renderRow).join('') || '<div class="mu2" style="padding:14px">No Small Caps match this filter right now.</div>'}
          </div>
        </section>

        <section class="soc-panel">
          <div class="soc-hd">
            <span class="tt bb-c">Mid &amp; Large Cap (ML/LC ≥ $2B) · Euphoria &amp; Panic (${mlList.length}/${mlAll.length})</span>
            <span class="sr">Swing / Theme Book · Separate from SC</span>
          </div>
          <div class="soc-list">
            ${mlList.slice(0, 60).map(renderRow).join('') || '<div class="mu2" style="padding:14px">No Mid/Large Caps match this filter right now.</div>'}
          </div>
        </section>
      </div>

      <div class="soc-mbg" id="socModalBg" hidden>
        <div class="soc-modal" role="dialog" aria-modal="true">
          <div class="soc-mhd">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <b id="socModSym" class="tabular" style="font-size:17px;color:#fff">—</b>
              <span id="socModMeta" class="tabular mu" style="font-size:12px"></span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
              <button type="button" class="soc-chip" data-soc-tf="2m">2M</button>
              <button type="button" class="soc-chip" data-soc-tf="10m">10M</button>
              <button type="button" class="soc-chip" data-soc-tf="1h">1H</button>
              <button type="button" class="soc-chip on" data-soc-tf="D">D</button>
              <button type="button" class="soc-chip" id="socToWl">Inspect in Watchlist →</button>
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
      .then((j) => {
        S.tickerCache.set(sym, j);
        // Re-paint rows (upgrades Divergence/Velocity on the list!) and modal side
        if (S.modalSym === sym) { paintModalSide(); }
      })
      .catch((e) => {
        S.tickerCache.set(sym, { ticker: sym, error: String(e?.message || e) });
        if (S.modalSym === sym) paintModalSide();
      })
      .finally(() => { S.tickerPending.delete(sym); });
  }

  function jumpToWatchlist(sym) {
    const clean = String(sym || '').trim().toUpperCase();
    if (!clean) return;
    S.modalSym = null;
    const bg = document.getElementById('socModalBg');
    if (bg) bg.hidden = true;
    if (typeof window.radarSelectTicker === 'function') {
      window.radarSelectTicker(clean);
    } else {
      window.radarSetSelected?.(clean);
      document.querySelector('.view-tab[data-view="today"]')?.click();
    }
  }

  function paintModalSide() {
    const side = document.getElementById('socModSide');
    if (!side || !S.modalSym) return;
    const sym = S.modalSym;
    const d = S.tickerCache.get(sym);
    const mr = S.mrBy.get(sym), en = S.enrichBy.get(sym), ns = S.nowBy.get(sym);
    const filings = S.secBy.get(sym) || [];
    const dilNote = S.dilMap?.[sym] || null;
    const pulseHit = (S.pulse?.items || []).find((x) => String(x.t || '').toUpperCase() === sym) || null;
    const capM = fin(en?.capM) ?? fin(mr?.cap) ?? fin(pulseHit?.capM);
    const isSC = !ETF_TICKERS.has(sym) && !LARGE_NON_R3000.has(sym) && (capM != null ? capM < 2000 : (mr?.bkt === 'MICRO' || mr?.bkt === 'SMALL'));
    const c = fin(ns?.p) ?? fin(en?.c) ?? fin(mr?.c);
    const d1 = fin(ns?.chg) ?? fin(en?.d1) ?? fin(mr?.d1);
    const d5 = fin(ns?.d5) ?? fin(en?.d5) ?? fin(mr?.d5);
    const x8 = fin(ns?.x8) ?? fin(en?.x8) ?? fin(mr?.x);
    const e8p = fin(ns?.e8p) ?? fin(en?.e8p) ?? fin(mr?.e8p);
    const z20 = fin(ns?.z20) ?? fin(mr?.z20);
    const bbOut = fin(en?.bbOut);
    const h52 = fin(mr?.h52) ?? fin(en?.h52);
    const off52 = c != null && h52 != null && h52 > 0 ? ((c / h52) - 1) * 100 : null;
    const rthH = fin(ns?.ses?.rth?.h), rthO = fin(ns?.ses?.rth?.o);
    const offHodPct = c != null && rthH != null && rthH > 0 ? ((c / rthH) - 1) * 100 : null;
    const intradayChg = c != null && rthO != null && rthO > 0 ? ((c / rthO) - 1) * 100 : null;

    if (isSC && !S.edgarCache.has(sym) && !S.edgarPending.has(sym)) {
      ensureEdgarForSC(sym, capM, c);
    }

    const bench = S.sectorLookup ? S.sectorLookup.resolve(sym, {
      secName: mr?.secName || null,
      indName: mr?.indName || null,
      itemSector: pulseHit?.sector || null,
    }) : null;
    const pack = classifyPackRegime(d1, bench);
    const links = buildArbLinks(sym);

    const launchpadCard = `<div class="soc-sub">
      <div class="soc-hd" style="margin-bottom:5px"><span class="tt">1-Click Social Arb Launchpad</span><span class="sr">${esc(sym)}</span></div>
      <div class="soc-drawer-links">
        <a class="soc-lbtn" href="${links.x}" target="_blank" rel="noopener noreferrer">X $${esc(sym)} Live ↗</a>
        <a class="soc-lbtn" href="${links.stocktwits}" target="_blank" rel="noopener noreferrer">StockTwits ↗</a>
        <a class="soc-lbtn" href="${links.reddit}" target="_blank" rel="noopener noreferrer">Reddit 7d ↗</a>
        <a class="soc-lbtn" href="${links.trends}" target="_blank" rel="noopener noreferrer">Google Trends ↗</a>
        <a class="soc-lbtn" href="${links.openinsider}" target="_blank" rel="noopener noreferrer">OpenInsider ↗</a>
        <a class="soc-lbtn" href="${links.sec}" target="_blank" rel="noopener noreferrer">SEC Full-Text ↗</a>
      </div>
    </div>`;

    if (!d) {
      side.innerHTML = `${launchpadCard}<div class="mu2" style="padding:12px">Pulling live StockTwits stream, Bull/Bear %, velocity &amp; Google News for ${esc(sym)}…</div>`;
      return;
    }
    if (d.error) {
      side.innerHTML = `${launchpadCard}<div class="soc-flag high">${esc(d.error)}</div>`;
      return;
    }

    const st = d.stocktwits || {}, rd = d.reddit;
    const meter = computeTickerCrowdScore({ bullPct: st.bullPct, x8, msgsPerHour: st.msgsPerHour, off52 });
    const sigInfo = computeSignals(pulseHit || { sources: ['ST'] }, {
      filings,
      hasFreshNews: S.newsFreshBy.has(sym) || Boolean(en?.headline),
      tickerSocial: d,
    });
    const divRes = classifyDivergence({
      d1, d5, x8, e8p, z20, bbOut, off52, offHodPct, intradayChg,
      buzzScore: pulseHit?.buzzScore ?? 60,
      sourcesCount: sigInfo.convergenceCount,
      stRank: pulseHit?.stRank ?? null,
      bullPct: st.bullPct,
      msgsPerHour: st.msgsPerHour,
      tagged: st.tagged,
    });

    const packHtml = pack
      ? `<div class="soc-sub tabular">
          <div class="soc-hd" style="margin-bottom:3px">
            <span class="tt">Sector / Group Context</span>
            ${pack.badge ? `<span class="soc-tag ${pack.kind === 'LONE_WOLF' ? 'wolf' : 'pack'}">${pack.badge}</span>` : '<span class="sr">Neutral</span>'}
          </div>
          <div style="font-size:11.5px;color:#cfd5de">
            Stock <b class="${ud(d1)}">${sg(d1, 1)}</b> vs ${esc(pack.label)} <b class="${ud(pack.groupD1)}">${sg(pack.groupD1, 1)}</b> · Spread <b class="${ud(pack.relD1)}">${sg(pack.relD1, 1)}</b>
          </div>
          <div class="mu2" style="font-size:11px;margin-top:3px">${esc(pack.note)}</div>
        </div>`
      : '';

    const divHtml = divRes.divergence
      ? `<div class="soc-flag ${divRes.divergence.kind === 'CAPITULATION_FLUSH' ? 'high' : 'warn'}">
          <b>${divRes.divergence.badge}${divRes.divergence.confirmed ? ' (LIVE SENTIMENT CONFIRMED)' : ''}:</b> ${esc(divRes.divergence.reason)}
        </div>`
      : '';

    // Small Cap ONLY SEC Risk Card (Left Pane Two Systems rule)
    let scRiskCard = '';
    if (isSC) {
      const edgar = S.edgarCache.get(sym) || null;
      const scRisk = computeSmallCapRisk({ isSC: true, filings, dilNote, edgar });
      scRiskCard = `<div class="soc-sub tabular">
        <div class="soc-hd" style="margin-bottom:4px">
          <span class="tt ema-c">Small Cap Risk Strip (SC Only)</span>
          <span class="sr">${edgar && !edgar.error ? 'SEC EDGAR Live' : (S.edgarPending.has(sym) ? 'Checking SEC…' : 'Static Filings')}</span>
        </div>
        ${scRisk?.chips?.length
          ? `<div style="display:flex;gap:5px;flex-wrap:wrap">${scRisk.chips.map((ch) => `<span class="soc-risk-item ${esc(ch.level)}">${esc(ch.text)}</span>`).join('')}</div>`
          : `<div class="mu2" style="font-size:11px">${S.edgarPending.has(sym) ? 'Pulling SEC EDGAR cash runway, shelf/ATM & origin…' : 'No immediate dilution, cash-runway, or foreign-origin flags.'}</div>`}
      </div>`;
    }

    const bullW = st.bullPct != null ? st.bullPct : 50;
    const bearW = st.bearPct != null ? st.bearPct : 50;
    const flagsHtml = (d.flags || []).length
      ? d.flags.map((f) => `<div class="soc-flag ${esc(f.level)}"><b>${f.level === 'high' ? '⚠ HIGH' : f.level === 'warn' ? '⚠ WATCH' : 'ℹ CROWD'}:</b> ${esc(f.label)}</div>`).join('')
      : `<div class="soc-sub mu2">No promo, dilution, or extreme euphoria/panic flags in the last ${st.msgsSampled || 0} posts.</div>`;

    side.innerHTML = `
      ${launchpadCard}
      ${divHtml}

      <div class="soc-sub tabular">
        <div class="soc-hd" style="margin-bottom:2px">
          <span class="tt">Crowd Meter</span>
          <span class="${meter.cls}" style="font-size:12px;font-weight:700">${meter.score} / 100 · ${meter.label}</span>
        </div>
        <div class="soc-track"><div class="soc-needle" style="left:${meter.score}%"></div></div>
        <div class="soc-scale"><span>0 · Panic</span><span>50 · Neutral</span><span>100 · Euphoria</span></div>
        <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#8d949e;margin-top:4px">
          <span>8EMA × ATR: <b class="ema-c">${sg(x8, 2, '×')}</b></span>
          <span>Off 52w High: <b class="${meter.beatenDown ? 'warn' : 'mu'}">${off52 != null ? off52.toFixed(0) + '%' : 'n/a'}</b></span>
        </div>
      </div>

      ${packHtml}
      ${scRiskCard}

      <div class="soc-sub tabular">
        <div class="soc-hd" style="margin-bottom:4px">
          <span class="tt">Live Retail Sentiment (StockTwits)</span>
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
        <div class="soc-sub">${d.news.map((n) => `<div class="soc-news-item"><a class="soc-link" href="${esc(n.link || n.url || '#')}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a></div>`).join('')}</div>
      </div>` : ''}

      <div>
        <div class="soc-hd" style="margin-bottom:5px"><span class="tt">Latest Live Retail Stream</span><span class="sr">12h MT</span></div>
        ${(st.messages || []).slice(0, 8).map((m) => `<div class="soc-post">
          <div class="soc-post-hd">
            <span><b style="color:#cfd3d8">@${esc(m.user)}</b>${m.sentiment ? ` <span class="${m.sentiment === 'Bullish' ? 'pos' : 'neg'}">${esc(m.sentiment)}</span>` : ''}</span>
            <span>${esc(mtClock(m.at))}</span>
          </div>
          <div class="soc-post-bd">${esc(m.body)}</div>
        </div>`).join('') || '<div class="mu2">No recent StockTwits messages found.</div>'}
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
    const mr = S.mrBy.get(sym), en = S.enrichBy.get(sym), ns = S.nowBy.get(sym);
    const price = fin(ns?.p) ?? fin(en?.c) ?? fin(mr?.c);
    const d1 = fin(ns?.chg) ?? fin(en?.d1) ?? fin(mr?.d1);
    const d5 = fin(ns?.d5) ?? fin(en?.d5) ?? fin(mr?.d5);
    const x8 = fin(ns?.x8) ?? fin(en?.x8) ?? fin(mr?.x);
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

  function openTicker(sym, tf = null) {
    sym = String(sym || '').trim().toUpperCase().replace(/^\$/, '');
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(sym)) return;
    if (tf) S.modalTf = tf;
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
        paint();
        return;
      }
      if (e.target.closest('#socToWl') && S.modalSym) {
        jumpToWatchlist(S.modalSym);
        return;
      }
      const wlBtn = e.target.closest('[data-soc-wl]');
      if (wlBtn) {
        e.stopPropagation();
        jumpToWatchlist(wlBtn.dataset.socWl);
        return;
      }
      const openTfBtn = e.target.closest('[data-soc-open-tf]');
      if (openTfBtn) {
        e.stopPropagation();
        openTicker(openTfBtn.dataset.socSymBtn, openTfBtn.dataset.socOpenTf);
        return;
      }
      if (e.target.closest('#socRefreshBtn')) { loadPulse(true); return; }
      if (e.target.closest('#socCheckBtn')) { const inp = document.getElementById('socSearch'); if (inp?.value) openTicker(inp.value); return; }
      const tfb = e.target.closest('[data-soc-tf]');
      if (tfb) { S.modalTf = tfb.dataset.socTf; paintModalChart(); return; }
      const flt = e.target.closest('[data-soc-filter]');
      if (flt) { S.filter = flt.dataset.socFilter; paint(); return; }
      const srt = e.target.closest('[data-soc-sort]');
      if (srt) { S.sort = srt.dataset.socSort; paint(); return; }
      if (e.target.closest('#socScRiskToggle')) { S.scSecOnly = !S.scSecOnly; paint(); return; }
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
        paint();
      }
    });
    window.addEventListener('resize', () => {
      const c = document.getElementById('socModChart');
      if (c && S.modalSym) redraw(c);
    });
    document.querySelector('.view-tab[data-view="social"]')?.addEventListener('click', () => {
      if (!S.pulse && !S.loading) loadPulse(false);
    });
    // Also support radar:view custom event if tab switched programmatically
    document.addEventListener('radar:view', (e) => {
      if (e.detail?.view === 'social' && !S.pulse && !S.loading) loadPulse(false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
