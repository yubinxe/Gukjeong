// 한국 경제 핵심 지표: 한국은행 경제통계시스템(ECOS) Open API
// 인증키는 환경변수 ECOS_API_KEY (ecos.bok.or.kr에서 무료 발급). 없으면 ECOS가 공개한 시험용 키 'sample'을 쓰며,
// 시험용 키는 한 번에 10건까지만 주므로 기간을 나눠 받는다.
import { fileURLToPath } from 'node:url';
// 로컬에서는 .env.local(배포 제외)에서 인증키를 읽는다. 배포 환경은 Vercel 환경변수를 쓴다
try { process.loadEnvFile(fileURLToPath(new URL('../.env.local', import.meta.url))); } catch {}
const KEY = process.env.ECOS_API_KEY || 'sample';
const MAXROWS = KEY === 'sample' ? 10 : 100;
const BASE = 'https://ecos.bok.or.kr/api/StatisticSearch';

const pad = (n) => String(n).padStart(2, '0');
function months(back, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth() - back, 1);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}`;
}
function quarter(back, from = new Date()) {
  const q0 = from.getFullYear() * 4 + Math.floor(from.getMonth() / 3) - back;
  return `${Math.floor(q0 / 4)}Q${(q0 % 4) + 1}`;
}

async function series(stat, cycle, start, end, items) {
  const url = `${BASE}/${KEY}/json/kr/1/${MAXROWS}/${stat}/${cycle}/${start}/${end}/${items}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  const j = await r.json();
  const rows = j.StatisticSearch?.row || [];
  return rows.map((x) => ({ t: x.TIME, v: Number(x.DATA_VALUE), unit: x.UNIT_NAME, name: x.ITEM_NAME1 })).filter((x) => Number.isFinite(x.v));
}
// 시험용 키 한도(10건) 때문에 긴 기간은 10개월씩 나눠 받는다
async function monthly(stat, items, n) {
  const chunks = [];
  for (let end = 0; end < n; end += MAXROWS) chunks.push(series(stat, 'M', months(Math.min(n, end + MAXROWS) - 1), months(end), items));
  const parts = await Promise.all(chunks);
  const map = new Map(parts.flat().map((x) => [x.t, x]));
  return [...map.values()].sort((a, b) => a.t.localeCompare(b.t));
}

const label = (t) => (t.includes('Q') ? `${t.slice(2, 4)}년 ${t.slice(5)}분기` : `${t.slice(2, 4)}.${t.slice(4, 6)}`);

// 지표 정의: 이 지면이 쓴 짧은 설명과, 값이 오르내릴 때의 일반적 의미 (교과서적 설명, 전망 아님)
const DEFS = [
  { id: 'base', name: '기준금리', unit: '%', digits: 2, src: '722Y001', items: '0101000', n: 20,
    what: '한국은행이 정하는 정책금리', read: '오르면 대출·예금 금리가 함께 오르는 경향이 있습니다.' },
  { id: 'cpi', name: '소비자물가 상승률', unit: '%', digits: 1, src: '901Y009', items: '0', n: 24, yoy: true,
    what: '1년 전 같은 달보다 소비자물가가 얼마나 올랐는지', read: '한국은행의 물가안정목표는 2%입니다.' },
  { id: 'unemp', name: '실업률', unit: '%', digits: 1, src: '901Y027', items: 'I61BC/I28B', n: 20,
    what: '일하려는 사람 가운데 일자리를 못 구한 사람 비율(계절조정)', read: '낮을수록 고용 사정이 좋다는 뜻입니다.' },
  { id: 'krw', name: '원/달러 환율', unit: '원', digits: 1, src: '731Y004', items: '0000001/0000100', n: 20,
    what: '1달러를 사는 데 드는 원화(월평균)', read: '오르면 원화 가치가 내려가 수입품 가격이 오르는 경향이 있습니다.' },
  { id: 'kgb3', name: '국고채 3년 금리', unit: '%', digits: 2, src: '721Y001', items: '5020000', n: 20,
    what: '정부가 빌리는 3년 만기 돈의 금리(월평균)', read: '시장이 예상하는 앞으로의 금리 흐름이 반영됩니다.' },
  { id: 'ca', name: '경상수지', unit: '억 달러', digits: 1, src: '301Y013', items: '000000', n: 20, scale: 0.01,
    what: '외국과 상품·서비스·소득을 주고받은 결과(월)', read: '흑자(+)면 외국에서 번 돈이 쓴 돈보다 많습니다.' },
  { id: 'gdp', name: '경제성장률', unit: '%', digits: 1, src: '200Y102', items: '10111', q: 8,
    what: '실질 GDP의 직전 분기 대비 증가율(계절조정)', read: '음수면 직전 분기보다 경제 규모가 줄었다는 뜻입니다.' },
];

export async function collectEcos() {
  const res = await Promise.allSettled(DEFS.map(async (d) => {
    let rows;
    if (d.q) {
      rows = await series(d.src, 'Q', quarter(d.q), quarter(0), d.items);
    } else {
      rows = await monthly(d.src, d.items, d.n);
      if (d.yoy) {
        // 전년 같은 달 대비 상승률(%) = (이번 달 / 1년 전 같은 달 - 1) × 100
        const by = new Map(rows.map((x) => [x.t, x.v]));
        rows = rows.map((x) => {
          const prev = by.get(`${Number(x.t.slice(0, 4)) - 1}${x.t.slice(4)}`);
          return prev ? { ...x, v: +(((x.v / prev) - 1) * 100).toFixed(2) } : null;
        }).filter(Boolean);
      }
    }
    if (d.scale) rows = rows.map((x) => ({ ...x, v: x.v * d.scale }));
    const pts = rows.slice(-12).map((x) => ({ t: x.t, label: label(x.t), v: +x.v.toFixed(d.digits + 1) }));
    if (!pts.length) throw new Error('no data');
    const last = pts.at(-1), prev = pts.at(-2);
    return {
      id: d.id, name: d.name, unit: d.unit, digits: d.digits, what: d.what, read: d.read,
      value: last.v, period: last.label, change: prev ? +(last.v - prev.v).toFixed(d.digits + 1) : null, prevPeriod: prev?.label || '',
      series: pts, stat: d.src,
    };
  }));
  return {
    fetchedAt: new Date().toISOString(),
    keyMode: KEY === 'sample' ? 'sample' : 'issued',
    items: res.filter((r) => r.status === 'fulfilled').map((r) => r.value),
    errors: DEFS.filter((_, i) => res[i].status === 'rejected').map((d) => `ecos:${d.id}`),
    source: { name: '한국은행 경제통계시스템(ECOS)', url: 'https://ecos.bok.or.kr' },
  };
}
