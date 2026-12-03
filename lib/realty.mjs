// 부동산 동향: 경제지표 → 대·내외 환경 → 주거 공급 → 주거 시장 이슈 → 비주거 순으로
// 공개 통계(한국은행 ECOS: 한국부동산원·국토교통부 원자료 수록), 규칙 기반 인사이트, 1주간 보도 제목·대표 사진을 묶는다.
import { enrichPhotos } from './photos.mjs';
import { fileURLToPath } from 'node:url';
try { process.loadEnvFile(fileURLToPath(new URL('../.env.local', import.meta.url))); } catch {}
const KEY = process.env.ECOS_API_KEY || 'sample';
const MAXROWS = KEY === 'sample' ? 10 : 100;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

async function get(url, type = 'json') {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return type === 'json' ? r.json() : r.text();
}
const pad = (n) => String(n).padStart(2, '0');
const ym = (back, d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth() - back, 1); return `${x.getFullYear()}${pad(x.getMonth() + 1)}`; };
const yq = (back, d = new Date()) => { const q = d.getFullYear() * 4 + Math.floor(d.getMonth() / 3) - back; return `${Math.floor(q / 4)}Q${(q % 4) + 1}`; };
const ymd = (back, d = new Date()) => { const x = new Date(d.getTime() - back * 86400000); return `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}`; };
const label = (t) => (t.includes('Q') ? `${t.slice(2, 4)}년 ${t.slice(5)}분기` : t.length === 8 ? `${t.slice(4, 6)}.${t.slice(6)}` : `${t.slice(2, 4)}.${t.slice(4, 6)}`);

async function ecos(stat, cycle, start, end, items) {
  // 시험용 키(10건)일 때는 기간을 나눠 받는다
  const rows = [];
  if (MAXROWS >= 100 || cycle !== 'M') {
    const j = await get(`https://ecos.bok.or.kr/api/StatisticSearch/${KEY}/json/kr/1/${MAXROWS}/${stat}/${cycle}/${start}/${end}/${items}`);
    rows.push(...(j.StatisticSearch?.row || []));
  } else {
    for (let b = 0; b < 30; b += 10) {
      const j = await get(`https://ecos.bok.or.kr/api/StatisticSearch/${KEY}/json/kr/1/10/${stat}/M/${ym(b + 9)}/${ym(b)}/${items}`).catch(() => ({}));
      rows.push(...(j.StatisticSearch?.row || []));
    }
  }
  const map = new Map(rows.map((x) => [x.TIME, { t: x.TIME, v: Number(x.DATA_VALUE), unit: x.UNIT_NAME }]));
  return [...map.values()].filter((x) => Number.isFinite(x.v)).sort((a, b) => a.t.localeCompare(b.t));
}

// 지수형은 전월 대비 %, 수량형은 전월 대비 증감, 금리는 %p
function pack(id, name, rows, { kind = 'index', unit = '', digits = 1, src, what, n = 24 } = {}) {
  if (!rows.length) throw new Error(`${id}: no data`);
  const s = rows.slice(-n).map((x) => ({ t: x.t, label: label(x.t), v: x.v }));
  const last = s.at(-1), prev = s.at(-2);
  const yearAgo = rows.find((x) => x.t === `${Number(last.t.slice(0, 4)) - 1}${last.t.slice(4)}`);
  const ch = (a, b) => (kind === 'index' ? +(((b / a) - 1) * 100).toFixed(2) : +(b - a).toFixed(digits));
  return {
    id, name, kind, unit, digits, src, what, value: last.v, period: last.label, prevPeriod: prev?.label || '',
    mom: prev ? ch(prev.v, last.v) : null, yoy: yearAgo ? ch(yearAgo.v, last.v) : null, series: s,
  };
}

const REGIONS = [['a0', '전국'], ['a1', '수도권'], ['a7', '서울'], ['a2', '지방']];
const UNSOLD = [['I410B', '서울'], ['I410E', '인천'], ['I410I', '경기'], ['I410C', '부산'], ['I410D', '대구'], ['I410F', '광주'], ['I410G', '대전'], ['I410H', '울산'], ['I410L', '세종'],
  ['I410J', '강원'], ['I410K', '충북'], ['I410S', '충남'], ['I410M', '전북'], ['I410N', '전남'], ['I410O', '경북'], ['I410P', '경남'], ['I410Q', '제주']];

async function stats() {
  const m0 = ym(0), m36 = ym(36);
  const jobs = {
    ...Object.fromEntries(REGIONS.map(([c, n]) => [`sale_${c}`, () => ecos('901Y149', 'M', m36, m0, `01/${c}`).then((r) => pack(`sale_${c}`, `${n} 아파트 매매가격`, r, { src: '한국부동산원(ECOS 901Y149)', what: '아파트 매매가격지수, 전월 대비 변동률' }))])),
    ...Object.fromEntries(REGIONS.map(([c, n]) => [`rent_${c}`, () => ecos('901Y150', 'M', m36, m0, `01/${c}`).then((r) => pack(`rent_${c}`, `${n} 아파트 전세가격`, r, { src: '한국부동산원(ECOS 901Y150)', what: '아파트 전세가격지수, 전월 대비 변동률' }))])),
    real_seoul: () => ecos('901Y089', 'M', m36, m0, '200').then((r) => pack('real_seoul', '서울 아파트 실거래가격', r, { src: '한국부동산원(ECOS 901Y089)', what: '실제 거래된 가격으로 만든 지수(발표가 1~2개월 늦음)' })),
    real_all: () => ecos('901Y089', 'M', m36, m0, '100').then((r) => pack('real_all', '전국 아파트 실거래가격', r, { src: '한국부동산원(ECOS 901Y089)', what: '실제 거래된 가격으로 만든 지수' })),
    unsold: () => ecos('901Y074', 'M', m36, m0, 'I410A').then((r) => pack('unsold', '전국 미분양 주택', r, { kind: 'count', unit: '호', digits: 0, src: '국토교통부(ECOS 901Y074)', what: '분양했지만 팔리지 않은 주택 수' })),
    unsold_cap: () => ecos('901Y074', 'M', m36, m0, 'I410R').then((r) => pack('unsold_cap', '수도권 미분양 주택', r, { kind: 'count', unit: '호', digits: 0, src: '국토교통부(ECOS 901Y074)', what: '수도권 미분양 주택 수' })),
    permit: () => ecos('901Y105', 'M', m36, m0, 'ALL').then((r) => pack('permit', '주택 인허가(올해 누계)', r, { kind: 'count', unit: '호', digits: 0, src: '국토교통부(ECOS 901Y105)', what: '그해 1월부터 누적한 주택건설 인허가 물량' })),
    mortgage: () => ecos('121Y006', 'M', m36, m0, 'BECBLA0302').then((r) => pack('mortgage', '주택담보대출 금리', r, { kind: 'rate', unit: '%', digits: 2, src: '한국은행(ECOS 121Y006)', what: '예금은행 신규취급액 기준 가중평균 금리' })),
    office: () => ecos('901Y096', 'Q', yq(12), yq(0), 'R71B').then((r) => pack('office', '서울 오피스 임대가격', r, { n: 12, src: '한국부동산원(ECOS 901Y096)', what: '오피스 임대가격지수, 전분기 대비' })),
    retail: () => ecos('901Y097', 'Q', yq(12), yq(0), 'R71B').then((r) => pack('retail', '서울 중대형 상가 임대가격', r, { n: 12, src: '한국부동산원(ECOS 901Y097)', what: '중대형 상가 임대가격지수, 전분기 대비' })),
    cd: () => ecos('817Y002', 'D', ymd(60), ymd(0), '010502000').then((r) => pack('cd', 'CD 91일', r, { kind: 'rate', unit: '%', digits: 2, n: 40, src: '한국은행(ECOS 817Y002)', what: '양도성예금증서 금리, 변동형 대출의 기준' })),
    kgb3: () => ecos('817Y002', 'D', ymd(60), ymd(0), '010200000').then((r) => pack('kgb3', '국고채 3년', r, { kind: 'rate', unit: '%', digits: 3, n: 40, src: '한국은행(ECOS 817Y002)', what: '정부가 3년 만기로 빌리는 금리' })),
    corp3: () => ecos('817Y002', 'D', ymd(60), ymd(0), '010300000').then((r) => pack('corp3', '회사채 3년(AA-)', r, { kind: 'rate', unit: '%', digits: 3, n: 40, src: '한국은행(ECOS 817Y002)', what: '우량 기업이 3년 만기로 빌리는 금리' })),
  };
  const keys = Object.keys(jobs);
  const res = await Promise.allSettled(keys.map((k) => jobs[k]()));
  const out = {}; const errors = [];
  keys.forEach((k, i) => (res[i].status === 'fulfilled' ? (out[k] = res[i].value) : errors.push(`realty:${k}`)));
  // 시도별 미분양 (최신 달)
  const reg = await Promise.allSettled(UNSOLD.map(([c, n]) => ecos('901Y074', 'M', ym(4), m0, c).then((r) => ({ name: n, v: r.at(-1)?.v, prev: r.at(-2)?.v, t: r.at(-1)?.t }))));
  out.unsoldRegions = reg.filter((r) => r.status === 'fulfilled' && Number.isFinite(r.value.v)).map((r) => ({ ...r.value, label: label(r.value.t) }));
  return { out, errors };
}

// ── 경제지표 상자 (리포트의 첫 단락 형식) ──
const TAPE = [
  ['usd', 'USD', 'KRW=X', 1], ['eur', 'EUR', 'EURKRW=X', 1], ['cny', 'CNY', 'CNYKRW=X', 1], ['jpy', 'JPY(100엔)', 'JPYKRW=X', 100],
  ['kospi', 'KOSPI', '^KS11', 1], ['kosdaq', 'KOSDAQ', '^KQ11', 1], ['dow', 'DOW', '^DJI', 1], ['nasdaq', 'NASDAQ', '^IXIC', 1],
  ['sse', '중국 상해', '000001.SS', 1], ['nikkei', 'NIKKEI', '^N225', 1], ['btc', 'BTC', 'BTC-KRW', 1],
];
async function tape() {
  const r = await Promise.allSettled(TAPE.map(async ([id, name, sym, scale]) => {
    const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=10d&interval=1d`);
    const x = j.chart.result[0];
    const c = (x.indicators.quote[0].close || []).filter((v) => v != null);
    const price = x.meta.regularMarketPrice * scale;
    const wk = c.length > 5 ? c.at(-6) * scale : null; // 1주(5거래일) 전
    return { id, name, price, w1: wk ? +(((price / wk) - 1) * 100).toFixed(2) : null, group: ['usd', 'eur', 'cny', 'jpy'].includes(id) ? '환율' : id === 'btc' ? '기타' : '증시' };
  }));
  return r.filter((x) => x.status === 'fulfilled').map((x) => x.value);
}

// ── 1주간 보도: 리포트 목차별 검색어 ──
const SECTIONS = [
  { id: 'macro', name: '대·내외 시장 환경', sub: '정책·제도·금융', q: ['부동산 정책', '주택 공급 대책 국토교통부', '주택담보대출 규제', '부동산 세제'] },
  { id: 'supply', name: '주거 상품 공급 동향', sub: '분양·청약·인허가', q: ['아파트 분양 일정', '아파트 청약 경쟁률', '분양가 상한', '공공주택 공급'] },
  { id: 'issue', name: '주거 시장 이슈', sub: '매매·전세·정비사업', q: ['아파트값', '전셋값', '재건축 재개발', '아파트 거래량'] },
  { id: 'nonres', name: '비주거 시장 동향', sub: '오피스·상가·물류·호텔', q: ['오피스 공실률', '오피스 빌딩 매매', '상가 공실률', '물류센터 공실', '호텔 매각 부동산', '지식산업센터 공실'] },
];
// 부동산 낱말이 제목에 있어야 하고, 정쟁성 제목은 뺀다
const TOPIC = /부동산|주택|아파트|집값|전세|월세|분양|청약|주담대|대출|LH|재건축|재개발|정비사업|공급|임대|건설|PF|토지|오피스|상가|물류|호텔|빌딩|거래량|공실/;
const POLITICS = /사찰|블랙리스트|지지율|법적\s?조치|탄핵|고발|여론조사/;
const NOISE = /공모주|증거금|IPO|일반청약|수요예측|운세|\[포토\]|\[사진\]|모델하우스 현장\s?사진|분양\s?광고|선착순|잔여세대|줍줍|특별공급\s?안내|홍보관|분양 중$/;
const dec = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim();
async function rss(q) {
  const xml = await get(`https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:7d`)}&hl=ko&gl=KR&ceid=KR:ko`, 'text');
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const g = (t) => dec((m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || '');
    const source = g('source'); let title = g('title');
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    return { title, source, link: g('link'), publishedAt: new Date(Date.parse(g('pubDate'))).toISOString(), q };
  }).filter((x) => x.title && !NOISE.test(x.title) && TOPIC.test(x.title) && !POLITICS.test(x.title));
}
const bigrams = (t) => { const s = t.replace(/[^가-힣a-zA-Z0-9]/g, ''); const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; };
const dice = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size || 1); };
// 비슷한 제목을 한 사안으로 묶고, 보도한 매체 수가 많은 순으로
function cluster(items) {
  const groups = [];
  for (const it of items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))) {
    const g = bigrams(it.title);
    const hit = groups.find((x) => dice(x.g, g) >= 0.42);
    if (hit) { if (!hit.items.some((y) => y.source === it.source)) hit.items.push(it); } else groups.push({ g, items: [it] });
  }
  return groups.map((x) => ({ ...x.items[0], outlets: new Set(x.items.map((y) => y.source)).size, also: x.items.slice(1, 4).map((y) => ({ source: y.source, link: y.link })) }))
    .sort((a, b) => b.outlets - a.outlets || b.publishedAt.localeCompare(a.publishedAt));
}
async function news() {
  return Promise.all(SECTIONS.map(async (s) => {
    const r = await Promise.allSettled(s.q.map(rss));
    const items = r.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
    return { id: s.id, name: s.name, sub: s.sub, items: cluster(items).slice(0, 8), raw: items };
  }));
}

// ── 보도에 많이 나온 말: 정해 둔 부동산 용어가 제목에 나온 기사 수 ──
const TERMS = [['재건축', /재건축/], ['재개발', /재개발/], ['정비사업', /정비사업/], ['전세', /전세|전셋/], ['월세', /월세/], ['청약', /청약/], ['분양', /분양/],
  ['대출 규제', /대출\s?규제|DSR|주담대\s?규제|LTV/], ['금리', /금리/], ['공급 대책', /공급\s?대책|주택\s?공급|공급\s?확대/], ['미분양', /미분양/], ['PF', /PF|프로젝트\s?파이낸싱/],
  ['LH', /LH/], ['토지거래허가', /토지거래허가|토허제|토허구역/], ['세금', /보유세|종부세|양도세|취득세|재산세|공시가/], ['거래량', /거래량|거래\s?건수/],
  ['신도시', /신도시/], ['공실', /공실/], ['경매', /경매/], ['오피스텔', /오피스텔/]];
function terms(raw) {
  return TERMS.map(([k, re]) => ({ k, n: raw.filter((x) => re.test(x.title)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 12);
}

// ── 핵심 인사이트: 통계에서 규칙으로 뽑은 사실 문장 (해석·전망 없음) ──
const streak = (series) => {
  const ch = series.slice(1).map((p, i) => p.v - series[i].v);
  const last = Math.sign(ch.at(-1) || 0);
  if (!last) return { dir: 0, n: 0 };
  let n = 0;
  for (let i = ch.length - 1; i >= 0 && Math.sign(ch[i]) === last; i--) n++;
  return { dir: last, n };
};
const pctOf = (a, b) => +(((b / a) - 1) * 100).toFixed(2);
function insights(S) {
  const out = [];
  const add = (id, tone, head, text, metric) => out.push({ id, tone, head, text, metric });
  const s7 = S.sale_a7, s2 = S.sale_a2, s0 = S.sale_a0, r7 = S.rent_a7;
  if (s7) {
    const k = streak(s7.series);
    const prevMom = pctOf(s7.series.at(-3).v, s7.series.at(-2).v);
    add('sale_a7', s7.mom >= 0 ? 'up' : 'down', `서울 아파트값 ${k.n}개월 연속 ${k.dir > 0 ? '상승' : '하락'}`,
      `${mon(s7.period)} 전월 대비 ${s7.mom > 0 ? '+' : ''}${s7.mom}%로, 직전 달(${prevMom > 0 ? '+' : ''}${prevMom}%)보다 ${Math.abs(s7.mom) > Math.abs(prevMom) ? '변동폭이 커졌습니다' : Math.abs(s7.mom) < Math.abs(prevMom) ? '변동폭이 줄었습니다' : '같습니다'}. 1년 전보다 ${s7.yoy > 0 ? '+' : ''}${s7.yoy}%.`,
      { v: s7.mom, unit: '%', label: '전월 대비' });
  }
  if (s7 && s2) {
    const both = s7.mom > 0 && s2.mom > 0;
    add('sale_a2', s2.mom >= 0 ? 'up' : 'down', both ? `서울 상승률, 지방의 ${(s7.mom / s2.mom).toFixed(1)}배` : `서울 ${s7.mom > 0 ? '상승' : '하락'} · 지방 ${s2.mom > 0 ? '상승' : s2.mom < 0 ? '하락' : '보합'}`,
      `같은 달 지방 아파트값은 ${s2.mom > 0 ? '+' : ''}${s2.mom}%, 1년 전보다 ${s2.yoy > 0 ? '+' : ''}${s2.yoy}%. 1년 상승률 격차는 ${(s7.yoy - s2.yoy).toFixed(1)}%p입니다.`,
      { v: +(s7.yoy - s2.yoy).toFixed(1), unit: '%p', label: '서울−지방 1년 격차' });
  }
  if (r7 && s7) {
    add('rent_a7', r7.mom >= 0 ? 'up' : 'down', `서울 전셋값 1년 ${r7.yoy > 0 ? '+' : ''}${r7.yoy}%`,
      `매매(${s7.yoy > 0 ? '+' : ''}${s7.yoy}%)보다 ${r7.yoy > s7.yoy ? '빠르게' : '느리게'} 움직였습니다. 이번 달 전세 ${r7.mom > 0 ? '+' : ''}${r7.mom}%.`,
      { v: r7.yoy, unit: '%', label: '1년 전 대비' });
  }
  const u = S.unsold, regs = S.unsoldRegions || [];
  if (u) {
    const k = streak(u.series);
    const top = [...regs].sort((a, b) => b.v - a.v)[0];
    const jump = [...regs].filter((x) => x.prev != null).sort((a, b) => (b.v - b.prev) - (a.v - a.prev))[0];
    const cap = S.unsold_cap;
    add('unsold', u.mom > 0 ? 'up' : 'down', `미분양 ${num0(u.value)}호, ${k.n}개월 연속 ${k.dir > 0 ? '증가' : '감소'}`,
      `${top ? `${top.name}${josa(top.name)} ${num0(top.v)}호로 가장 많고` : ''}${jump && jump.v - jump.prev > 0 ? `, 한 달 새 ${jump.name}${josa(jump.name)} ${num0(jump.v - jump.prev)}호 늘었습니다` : ''}.${cap ? ` 수도권 비중 ${Math.round((cap.value / u.value) * 100)}%.` : ''}`,
      { v: u.mom, unit: '호', label: '전월 대비' });
  }
  const m = S.mortgage;
  if (m) {
    const k = streak(m.series);
    add('mortgage', m.mom > 0 ? 'up' : 'down', `주담대 금리 ${m.value}%${k.n >= 2 ? `, ${k.n}개월 연속 ${k.dir > 0 ? '상승' : '하락'}` : ''}`,
      `1년 전보다 ${m.yoy > 0 ? '+' : ''}${m.yoy}%p. 변동형 대출의 기준인 CD 91일물은 ${S.cd ? `${S.cd.value}%` : '—'}입니다.`,
      { v: m.mom, unit: '%p', label: '전월 대비' });
  }
  const p = S.permit;
  if (p && p.yoy != null) {
    const ly = p.value - p.yoy;
    add('permit', p.yoy >= 0 ? 'up' : 'down', `주택 인허가 누계 작년보다 ${p.yoy >= 0 ? '많음' : '적음'}`,
      `올해 ${Number(p.period.slice(3))}월까지 ${num0(p.value)}호로, 작년 같은 기간(${num0(ly)}호)보다 ${num0(Math.abs(p.yoy))}호(${pctOf(ly, p.value)}%) ${p.yoy >= 0 ? '많습니다' : '적습니다'}. 인허가는 2~3년 뒤 공급의 선행 지표입니다.`,
      { v: pctOf(ly, p.value), unit: '%', label: '작년 같은 기간 대비' });
  }
  const rs = S.real_seoul;
  if (rs) add('real_seoul', rs.mom >= 0 ? 'up' : 'down', `서울 실거래가 1년 ${rs.yoy > 0 ? '+' : ''}${rs.yoy}%`,
    `실제 거래 가격 기준(${mon(rs.period)}). 호가·시세 중심의 가격지수(${s7 ? `${s7.yoy > 0 ? '+' : ''}${s7.yoy}%` : '—'})보다 ${s7 && rs.yoy > s7.yoy ? '더 크게' : '덜'} 올랐습니다.`,
    { v: rs.yoy, unit: '%', label: '1년 전 대비' });
  return out;
}
const num0 = (n) => Math.round(n).toLocaleString('ko-KR');
const mon = (p) => (/^\d{2}\.\d{2}$/.test(p) ? `${Number(p.slice(3))}월` : p);
// 받침이 있으면 '이', 없으면 '가'
const josa = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '이' : '가'; };

export async function collectRealty() {
  const t0 = Date.now();
  const [st, tp, nw] = await Promise.allSettled([stats(), tape(), news()]);
  const s = st.status === 'fulfilled' ? st.value : { out: {}, errors: ['realty:stats'] };
  const sections = nw.status === 'fulfilled' ? nw.value : [];
  // 목차별 머리기사 사진·요약: 언론사 원문의 대표 이미지(og:image)
  const heads = sections.flatMap((x) => x.items.slice(0, 3));
  await enrichPhotos(heads, { limit: 12, deadline: 10000 }).catch(() => 0);
  // 여러 검색어·목차에 겹쳐 잡힌 기사는 한 번만 센다
  const seen = new Set();
  const raw = sections.flatMap((x) => x.raw || []).filter((x) => { const k = x.title.replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, 30); return !seen.has(k) && seen.add(k); });
  return {
    fetchedAt: new Date().toISOString(), took: Date.now() - t0,
    stats: s.out, insights: insights(s.out), tape: tp.status === 'fulfilled' ? tp.value : [],
    sections: sections.map(({ raw: r, ...x }) => x), terms: terms(raw), volume: sections.map((x) => ({ name: x.name, n: new Set((x.raw || []).map((y) => y.title.replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, 30))).size })), articles: raw.length,
    errors: [...s.errors, ...(tp.status === 'rejected' ? ['realty:tape'] : []), ...(nw.status === 'rejected' ? ['realty:news'] : [])],
  };
}
