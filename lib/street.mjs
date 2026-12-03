// 시장 분석: 미국장·한국장 시황, 우량주 상태판, 이상 신호, 종목별 사건·사고
// 시세: Yahoo Finance(일봉·분봉, 미국은 지연 시세) + 네이버 증권(국내 실시간 값·거래량·시총·투자자별 매매, 종목 로고)
// 뉴스: Google 뉴스 RSS(제목·매체·시각·원문 주소만). 분류는 제목 낱말 규칙이며 투자 권유가 아니다.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, type = 'json', tries = 2) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8' }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return type === 'json' ? await r.json() : await r.text();
    } catch (e) {
      if (i === tries - 1) throw e;
      await sleep(400 * (i + 1));
    }
  }
}
const numOf = (s) => Number(String(s ?? '').replace(/[,%배원]/g, ''));

// ── 대상: 지수와 시가총액 상위 우량주 (이 지면 선정) ──
export const US_INDEX = [
  { id: 'spx', name: 'S&P 500', sym: '^GSPC', digits: 2 },
  { id: 'ixic', name: '나스닥 종합', sym: '^IXIC', digits: 2 },
  { id: 'dji', name: '다우존스', sym: '^DJI', digits: 2 },
  { id: 'sox', name: '필라델피아 반도체', sym: '^SOX', digits: 2 },
  { id: 'rut', name: '러셀 2000', sym: '^RUT', digits: 2 },
  { id: 'vix', name: 'VIX 변동성', sym: '^VIX', digits: 2 },
  { id: 'tnx', name: '미 국채 10년', sym: '^TNX', digits: 3, unit: '%' },
  { id: 'dxy', name: '달러 인덱스', sym: 'DX-Y.NYB', digits: 2 },
];
export const KR_INDEX = [
  { id: 'kospi', name: '코스피', sym: '^KS11', digits: 2, nv: 'KOSPI' },
  { id: 'kosdaq', name: '코스닥', sym: '^KQ11', digits: 2, nv: 'KOSDAQ' },
  { id: 'n225', name: '일본 닛케이 225', sym: '^N225', digits: 2 },
  { id: 'usdkrw', name: '원/달러', sym: 'KRW=X', digits: 1, unit: '원' },
];
// link: 업종이 겹쳐 함께 보는 국내 종목 (이 지면 분류, 인과 주장 아님)
export const US_STOCKS = [
  { id: 'NVDA', name: '엔비디아', en: 'Nvidia', nv: 'NVDA.O', sector: '반도체', link: ['000660', '005930'] },
  { id: 'MSFT', name: '마이크로소프트', en: 'Microsoft', nv: 'MSFT.O', sector: '빅테크' },
  { id: 'AAPL', name: '애플', en: 'Apple', nv: 'AAPL.O', sector: '빅테크', link: ['005930'] },
  { id: 'GOOGL', name: '알파벳', en: 'Alphabet Google', nv: 'GOOGL.O', sector: '빅테크', link: ['035420'] },
  { id: 'AMZN', name: '아마존', en: 'Amazon', nv: 'AMZN.O', sector: '빅테크' },
  { id: 'META', name: '메타', en: 'Meta Platforms', nv: 'META.O', sector: '빅테크', link: ['035420', '035720'] },
  { id: 'AVGO', name: '브로드컴', en: 'Broadcom', nv: 'AVGO.O', sector: '반도체', link: ['000660'] },
  { id: 'TSM', name: 'TSMC', en: 'TSMC', nv: 'TSM', sector: '반도체', link: ['005930'] },
  { id: 'MU', name: '마이크론', en: 'Micron', nv: 'MU.O', sector: '반도체', link: ['000660', '005930'] },
  { id: 'TSLA', name: '테슬라', en: 'Tesla', nv: 'TSLA.O', sector: '자동차·전기차', link: ['373220', '005380'] },
  { id: 'JPM', name: 'JP모건', en: 'JPMorgan', nv: 'JPM', sector: '금융', link: ['105560', '055550'] },
  { id: 'BRK-B', name: '버크셔 해서웨이', en: 'Berkshire Hathaway', nv: 'BRKb', sector: '금융' },
  { id: 'LLY', name: '일라이 릴리', en: 'Eli Lilly', nv: 'LLY', sector: '헬스케어', link: ['207940', '068270'] },
  { id: 'XOM', name: '엑슨모빌', en: 'Exxon Mobil', nv: 'XOM', sector: '에너지' },
  { id: 'LMT', name: '록히드마틴', en: 'Lockheed Martin', nv: 'LMT', sector: '방산', link: ['012450'] },
];
export const KR_STOCKS = [
  { id: '005930', name: '삼성전자', sector: '반도체' },
  { id: '000660', name: 'SK하이닉스', sector: '반도체' },
  { id: '373220', name: 'LG에너지솔루션', sector: '2차전지' },
  { id: '207940', name: '삼성바이오로직스', sector: '바이오' },
  { id: '005380', name: '현대차', sector: '자동차' },
  { id: '000270', name: '기아', sector: '자동차' },
  { id: '068270', name: '셀트리온', sector: '바이오' },
  { id: '105560', name: 'KB금융', sector: '금융' },
  { id: '055550', name: '신한지주', sector: '금융' },
  { id: '012450', name: '한화에어로스페이스', sector: '방산' },
  { id: '329180', name: 'HD현대중공업', sector: '조선' },
  { id: '034020', name: '두산에너빌리티', sector: '원전·에너지' },
  { id: '005490', name: 'POSCO홀딩스', sector: '철강·소재' },
  { id: '035420', name: 'NAVER', sector: '인터넷' },
  { id: '035720', name: '카카오', sector: '인터넷' },
  { id: '028260', name: '삼성물산', sector: '지주' },
];
const ySym = (s, kr) => (kr ? `${s.id}.KS` : s.id);

// 차트 요청은 이 목록의 종목·지수만 허용한다 (임의 주소 중계 방지)
export const CHART_SYMBOLS = new Set([
  ...US_INDEX.map((x) => x.sym), ...KR_INDEX.map((x) => x.sym), ...US_STOCKS.map((x) => x.id), ...KR_STOCKS.map((x) => `${x.id}.KS`),
]);

// ── 일봉: 1년 치로 등락률·52주 위치·거래량 배수·20일선 계산 ──
async function daily(sym) {
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1y&interval=1d`);
  const r = j.chart.result[0];
  const q = r.indicators.quote[0];
  const off = r.meta.gmtoffset || 0;
  const bars = (r.timestamp || []).map((t, i) => ({ d: new Date((t + off) * 1000).toISOString().slice(0, 10), c: q.close[i], v: q.volume?.[i] ?? null }))
    .filter((b) => b.c != null);
  return { meta: r.meta, bars };
}

function metrics(bars, live = {}) {
  const b = bars.map((x) => ({ ...x }));
  const today = live.date || b.at(-1)?.d;
  // 실시간 값이 있으면 마지막 일봉을 그 값으로 맞추거나 새 날로 잇는다
  if (live.price) {
    if (b.length && b.at(-1).d === today) Object.assign(b.at(-1), { c: live.price, v: live.volume ?? b.at(-1).v });
    else b.push({ d: today, c: live.price, v: live.volume ?? null });
  }
  const c = b.map((x) => x.c);
  const last = c.at(-1);
  const prev = live.prevClose ?? c.at(-2);
  const back = (n) => (c.length > n ? c.at(-1 - n) : null);
  const pct = (a, z) => (a && z ? +(((z / a) - 1) * 100).toFixed(2) : null);
  const ystart = b.find((x) => x.d.slice(0, 4) === today.slice(0, 4))?.c;
  const hi = Math.max(...c), lo = Math.min(...c);
  const vols = b.map((x) => x.v).filter((v) => v != null);
  const avg20 = vols.length > 21 ? vols.slice(-21, -1).reduce((a, v) => a + v, 0) / 20 : null;
  const ma = (n, end = c.length) => (end >= n ? c.slice(end - n, end).reduce((a, v) => a + v, 0) / n : null);
  const ma20 = ma(20), ma20p = ma(20, c.length - 1);
  return {
    price: last, prevClose: prev, d1: pct(prev, last), d5: pct(back(5), last), m1: pct(back(21), last), ytd: pct(ystart, last),
    hi52: hi, lo52: lo, pos52: hi > lo ? Math.round(((last - lo) / (hi - lo)) * 100) : null,
    fromHi: pct(hi, last),
    volume: b.at(-1).v, volRatio: avg20 && b.at(-1).v ? +(b.at(-1).v / avg20).toFixed(2) : null,
    ma20: ma20 ? +ma20.toFixed(2) : null, ma20gap: ma20 ? pct(ma20, last) : null,
    cross: ma20 && ma20p && c.length > 2 ? (c.at(-2) < ma20p && last > ma20 ? 'up' : c.at(-2) > ma20p && last < ma20 ? 'down' : '') : '',
    spark: c.slice(-60).map((v) => +v.toFixed(2)), dates: b.slice(-60).map((x) => x.d),
    date: today,
  };
}

// ── 네이버: 국내 실시간 값·거래량·시총·PER, 해외 종목 한글명·로고 ──
async function naverKr(code) {
  const [basic, integ] = await Promise.all([
    get(`https://m.stock.naver.com/api/stock/${code}/basic`),
    get(`https://m.stock.naver.com/api/stock/${code}/integration`).catch(() => null),
  ]);
  const info = Object.fromEntries((integ?.totalInfos || []).map((x) => [x.code, x.value]));
  return {
    price: numOf(basic.closePrice), prevClose: numOf(info.lastClosePrice) || null, volume: numOf(info.accumulatedTradingVolume) || null,
    date: basic.localTradedAt?.slice(0, 10), status: basic.marketStatus === 'OPEN' ? '장중' : '장 마감', asOf: basic.localTradedAt,
    logo: basic.itemLogoPngUrl || '', cap: info.marketValue || '', per: info.per || '', foreign: info.foreignRate || '', value: info.accumulatedTradingValue || '',
  };
}
async function naverUs(code) {
  const j = await get(`https://api.stock.naver.com/stock/${code}/basic`);
  return { logo: j.itemLogoPngUrl || '', nameKo: j.stockName || '' };
}
async function naverIndex(code) {
  const j = await get(`https://m.stock.naver.com/api/index/${code}/integration`);
  const t = j.dealTrendInfo || {};
  return t.bizdate ? { date: t.bizdate, personal: numOf(t.personalValue), foreign: numOf(t.foreignValue), institution: numOf(t.institutionalValue) } : null;
}

// ── 뉴스: 종목별 24시간 제목 ──
const NOISE_KO = /특징주|급등주|테마주|관련주|추천주|리딩방|무료\s?추천|종목\s?추천|운세|\[포토\]|\[사진\]|주가\s?전망은|대박|폭등\s?예고|지금\s?사야|매수\s?타이밍|AI\s?분석\s?리포트|오늘의\s?증시\s?키워드|이 시각 증권가/;
const NOISE_EN = /should you buy|time to buy|to buy now|buy right now|prediction|motley|zacks rank|millionaire|could soar|reasons to|is it too late|top stocks? to|dividend stocks? to|forget\b|beat the market|stock of the (day|week)|\bvs\.? \w+: which/i;
const RISK_KO = /소송|리콜|화재|사고|압수수색|기소|제재|과징금|파업|해킹|유출|적자|하향|급락|폭락|조사\s?착수|벌금|규제|중단|결함|사망|담합|횡령|배임|경고|쇼크|부진|반독점|관세/;
const RISK_EN = /lawsuit|\bsues?\b|recall|probe|investigat|\bfined?\b|strike|downgrad|plunge|tumble|antitrust|\bban\b|halt|breach|hack|cuts? (guidance|forecast|outlook)|\bmiss(es|ed)?\b|layoff|warning|slump|tariff|sell-?off|crash/i;
const OPP_KO = /수주|역대\s?최대|최대\s?판매|최대치|공급\s?계약|계약\s?체결|사상\s?최대|최대\s?실적|흑자|상향|자사주|배당|인수|합병|승인|출시|양산|신고가|투자\s?유치|협력|MOU|호실적|어닝\s?서프라이즈|돌파|급등/;
const OPP_EN = /\bbeats?\b|upgrad|record|buyback|dividend|acquir|\bdeal\b|approv|launch|contract|surge|soar|raises? (guidance|forecast|outlook)|partnership|all-time high|rall(y|ies)|jumps?/i;
const EARN = /실적|영업이익|매출|잠정|earnings|revenue|quarter|guidance|EPS/i;

export function classify(title, lang) {
  if ((lang === 'ko' ? NOISE_KO : NOISE_EN).test(title)) return '노이즈';
  const risk = (lang === 'ko' ? RISK_KO : RISK_EN).test(title);
  const opp = (lang === 'ko' ? OPP_KO : OPP_EN).test(title);
  if (risk && !opp) return '위험';
  if (opp && !risk) return '기회';
  if (risk && opp) return '혼재';
  return EARN.test(title) ? '실적' : '일반';
}
const dec = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim();
async function news(q, lang) {
  const loc = lang === 'ko' ? 'hl=ko&gl=KR&ceid=KR:ko' : 'hl=en-US&gl=US&ceid=US:en';
  const xml = await get(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&${loc}`, 'text');
  const seen = new Set();
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const g = (t) => dec((m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || '');
    const source = g('source');
    let title = g('title');
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const key = title.replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, 28);
    if (!title || seen.has(key)) continue;
    seen.add(key);
    const t = Date.parse(g('pubDate'));
    if (!Number.isFinite(t) || Date.now() - t > 36 * 3600000) continue;
    out.push({ title, source, link: g('link'), publishedAt: new Date(t).toISOString(), type: classify(title, lang) });
    if (out.length >= 8) break;
  }
  return out;
}

// ── 신호: 숫자 규칙만으로 '눈여겨볼 움직임'을 뽑는다 ──
function signalsOf(s, market) {
  const out = [];
  const m = s.m;
  if (!m) return out;
  const add = (kind, tone, text, w) => out.push({ id: s.id, name: s.name, market, kind, tone, text, w });
  if (m.d1 != null && Math.abs(m.d1) >= 3) add('큰 변동', m.d1 > 0 ? '기회' : '주의', `하루 ${m.d1 > 0 ? '+' : ''}${m.d1}%`, Math.abs(m.d1));
  if (m.volRatio != null && m.volRatio >= 1.8) add('거래량 급증', m.d1 >= 0 ? '기회' : '주의', `거래량 20일 평균의 ${m.volRatio}배`, m.volRatio * 1.5);
  if (m.hi52 && m.price >= m.hi52 * 0.98) add('52주 신고가권', '기회', `52주 최고가 대비 ${m.fromHi}%`, 3);
  if (m.lo52 && m.price <= m.lo52 * 1.02) add('52주 신저가권', '주의', '52주 최저가 2% 이내', 3);
  if (m.cross === 'up') add('20일선 돌파', '기회', `20일 이동평균 위로 (${m.ma20gap > 0 ? '+' : ''}${m.ma20gap}%)`, 2);
  if (m.cross === 'down') add('20일선 이탈', '주의', `20일 이동평균 아래로 (${m.ma20gap}%)`, 2);
  const risk = s.news.filter((n) => n.type === '위험').length, opp = s.news.filter((n) => n.type === '기회').length;
  if (risk >= 2) add('위험 보도', '주의', `위험 낱말 제목 ${risk}건`, risk);
  if (opp >= 2) add('기회 보도', '기회', `기회 낱말 제목 ${opp}건`, opp * 0.8);
  return out;
}

async function stockOf(s, kr) {
  const [d, nv, nw] = await Promise.allSettled([
    daily(ySym(s, kr)),
    kr ? naverKr(s.id) : naverUs(s.nv),
    news(kr ? `${s.name} when:1d` : `"${s.en}" stock when:1d`, kr ? 'ko' : 'en'),
  ]);
  if (d.status === 'rejected' && !(kr && nv.status === 'fulfilled')) throw d.reason;
  const n = nv.status === 'fulfilled' ? nv.value : {};
  const meta = d.status === 'fulfilled' ? d.value.meta : {};
  let live;
  if (kr) live = n.price ? n : {};
  else live = { price: meta.regularMarketPrice, volume: meta.regularMarketVolume, date: meta.regularMarketTime ? new Date((meta.regularMarketTime + (meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10) : undefined };
  const m = d.status === 'fulfilled' ? metrics(d.value.bars, live) : null;
  return {
    id: s.id, sym: ySym(s, kr), name: kr ? s.name : (s.name || n.nameKo), en: s.en || '', sector: s.sector, link: s.link || [],
    logo: n.logo || '', cap: n.cap || '', per: n.per || '', foreign: n.foreign || '', value: n.value || '',
    asOf: kr ? n.asOf || '' : meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : '',
    status: kr ? n.status || '' : '', m, news: nw.status === 'fulfilled' ? nw.value : [],
    source: kr ? '네이버 금융(실시간)·Yahoo Finance(일봉)' : 'Yahoo Finance(지연 시세)',
  };
}
async function indexOf(x) {
  const [d, flow] = await Promise.allSettled([daily(x.sym), x.nv ? naverIndex(x.nv) : Promise.resolve(null)]);
  if (d.status === 'rejected') throw d.reason;
  const meta = d.value.meta;
  const live = { price: meta.regularMarketPrice, date: new Date((meta.regularMarketTime + (meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10) };
  return { id: x.id, sym: x.sym, name: x.name, digits: x.digits, unit: x.unit || '', m: metrics(d.value.bars, live), flow: flow.status === 'fulfilled' ? flow.value : null,
    asOf: new Date(meta.regularMarketTime * 1000).toISOString() };
}

const settle = async (list, fn) => {
  const r = await Promise.allSettled(list.map(fn));
  return { ok: r.filter((x) => x.status === 'fulfilled').map((x) => x.value), bad: list.filter((_, i) => r[i].status === 'rejected').map((x) => x.id) };
};

export async function collectStreet() {
  const t0 = Date.now();
  const [ui, ki, us, kr] = await Promise.all([
    settle(US_INDEX, indexOf), settle(KR_INDEX, indexOf),
    settle(US_STOCKS, (s) => stockOf(s, false)), settle(KR_STOCKS, (s) => stockOf(s, true)),
  ]);
  const breadth = (list) => ({ up: list.filter((s) => s.m?.d1 > 0).length, down: list.filter((s) => s.m?.d1 < 0).length, total: list.length });
  const signals = [...us.ok.flatMap((s) => signalsOf(s, '미국')), ...kr.ok.flatMap((s) => signalsOf(s, '한국'))].sort((a, b) => b.w - a.w);
  return {
    fetchedAt: new Date().toISOString(), took: Date.now() - t0,
    us: { index: ui.ok, stocks: us.ok, breadth: breadth(us.ok) },
    kr: { index: ki.ok, stocks: kr.ok, breadth: breadth(kr.ok) },
    signals,
    errors: [...ui.bad, ...ki.bad, ...us.bad, ...kr.bad].map((x) => `street:${x}`),
  };
}

// ── 분봉: 화면에서 종목을 열 때 따로 부른다 ──
const RANGES = { '1d:1m': ['1d', '1m'], '1d:5m': ['1d', '5m'], '5d:15m': ['5d', '15m'], '1mo:1d': ['1mo', '1d'], '1y:1d': ['1y', '1d'] };
export async function chartOf(sym, key = '1d:5m') {
  if (!CHART_SYMBOLS.has(sym)) throw new Error('허용되지 않은 종목');
  const [range, interval] = RANGES[key] || RANGES['1d:5m'];
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}&includePrePost=false`);
  const r = j.chart.result[0];
  const q = r.indicators.quote[0];
  const pts = (r.timestamp || []).map((t, i) => ({ t: t * 1000, c: q.close[i], v: q.volume?.[i] ?? null })).filter((p) => p.c != null);
  return { sym, range, interval, tz: r.meta.exchangeTimezoneName, gmtoffset: r.meta.gmtoffset || 0, prevClose: r.meta.chartPreviousClose ?? r.meta.previousClose ?? null,
    price: r.meta.regularMarketPrice, points: pts.map((p) => [p.t, +p.c.toFixed(4), p.v]) };
}
