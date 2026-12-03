// 해외 토픽 · 실시간 기사 검색
// 출처: Google 뉴스 RSS(국내 ko-KR, 해외 en-US). 제목·매체·시각·원문 링크만 쓰고 본문은 가져오지 않는다.
// 해외 기사 제목은 서버에서 한국어로 기계 번역(translate.mjs)해 titleKo로 붙인다.

import { translateTitles } from './translate.mjs';
import { articleType, words, wdice } from './foreign.mjs';
import { enrichPhotos } from './photos.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

// 해외 주요 매체 (도메인 → 한국어 이름·나라). 공개된 정보만 적고 성향은 판정하지 않는다
export const MAJOR = [
  ['reuters.com', '로이터', '영국'], ['apnews.com', 'AP통신', '미국'], ['bloomberg.com', '블룸버그', '미국', 1],
  ['nytimes.com', '뉴욕타임스', '미국', 1], ['wsj.com', '월스트리트저널', '미국', 1], ['washingtonpost.com', '워싱턴포스트', '미국', 1],
  ['cnn.com', 'CNN', '미국'], ['nbcnews.com', 'NBC뉴스', '미국'], ['cbsnews.com', 'CBS뉴스', '미국'], ['abcnews.go.com', 'ABC뉴스', '미국'],
  ['npr.org', 'NPR', '미국'], ['pbs.org', 'PBS', '미국'], ['politico.com', '폴리티코', '미국'], ['axios.com', '악시오스', '미국'],
  ['thehill.com', '더힐', '미국'], ['foxnews.com', '폭스뉴스', '미국'], ['cnbc.com', 'CNBC', '미국'], ['time.com', '타임', '미국'],
  ['usatoday.com', 'USA투데이', '미국'], ['latimes.com', 'LA타임스', '미국'], ['theatlantic.com', '애틀랜틱', '미국', 1],
  ['newsweek.com', '뉴스위크', '미국'], ['foreignpolicy.com', '포린폴리시', '미국', 1],
  ['bbc.com', 'BBC', '영국'], ['bbc.co.uk', 'BBC', '영국'], ['theguardian.com', '가디언', '영국'], ['ft.com', '파이낸셜타임스', '영국', 1],
  ['economist.com', '이코노미스트', '영국', 1], ['telegraph.co.uk', '텔레그래프', '영국', 1], ['independent.co.uk', '인디펜던트', '영국'],
  ['thetimes.com', '더타임스', '영국', 1], ['news.sky.com', '스카이뉴스', '영국'],
  ['france24.com', '프랑스24', '프랑스'], ['lemonde.fr', '르몽드', '프랑스', 1], ['dw.com', '도이체벨레', '독일'], ['euronews.com', '유로뉴스', '프랑스'],
  ['politico.eu', '폴리티코 유럽', '벨기에'], ['aljazeera.com', '알자지라', '카타르'], ['timesofisrael.com', '타임스오브이스라엘', '이스라엘'],
  ['kyivindependent.com', '키이우인디펜던트', '우크라이나'], ['asia.nikkei.com', '닛케이아시아', '일본', 1], ['japantimes.co.jp', '재팬타임스', '일본'],
  ['english.kyodonews.net', '교도통신', '일본'], ['nhk.or.jp', 'NHK', '일본'], ['scmp.com', '사우스차이나모닝포스트', '홍콩(중국)'],
  ['straitstimes.com', '스트레이츠타임스', '싱가포르'], ['abc.net.au', 'ABC 호주', '호주'], ['cbc.ca', 'CBC', '캐나다'],
].map(([site, ko, country, paywall]) => ({ site, ko, country, paywall: !!paywall }));

export const majorOf = (host) => MAJOR.find((m) => host === m.site || host.endsWith(`.${m.site}`));

// 해외 토픽: 지금 세계가 주목하는 주제. 검색어는 영어 Google 뉴스 문법
// 미국 관련 제목은 '미국 정치'로 모은다 (세계 선거 등 다른 주제에서 뺀다)
const US_STATES = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming';
const US_RE = new RegExp(`U\\.S\\.|\\b(Trump|Trump's|US|USA|America|American|Americans|Democrats?|Democratic|Republicans?|GOP|midterms?|Congress|congressional|House|Senate|Senators?|governor|gubernatorial|White House|Vance|Biden|Harris|Pelosi|Schumer|Jeffries|Newsom|Mamdani|${US_STATES})\\b`);
const ELECTION_RE = /elect|vote|voter|voting|ballot|poll|referendum|campaign|coalition|candidate|parliament|prime minister|presidential|landslide|runoff/i;
const COUNTRIES = 'Israel OR Japan OR Germany OR France OR Britain OR UK OR India OR Brazil OR Canada OR Australia OR "South Africa" OR Netherlands OR Spain OR Italy OR Poland OR Hungary OR Mexico OR Argentina OR Colombia OR Peru OR Chile OR Taiwan OR Philippines OR Thailand OR Turkey OR Pakistan OR Bangladesh OR Nepal OR Nigeria OR Kenya OR Iraq OR Lebanon OR Portugal OR Sweden OR Denmark OR Norway OR Czech OR Romania OR Bulgaria OR Ireland OR Scotland OR "New Zealand" OR Malaysia OR Indonesia OR Ethiopia OR Uganda OR Tanzania OR Zambia';
export const TOPICS = [
  { id: 'us', name: '미국 정치', note: '중간선거(11월 3일 투표) · 백악관 · 의회', q: '(midterm OR midterms OR Trump OR "White House" OR Congress OR "House majority" OR "Senate majority" OR governor) when:2d', take: 40, keep: 12 },
  { id: 'elections', name: '세계 선거', note: '미국 외 각국 선거·국민투표 · 최근 7일', days: 7, exclude: [US_RE, /\b(midterms?|election day|I Voted|dark money|central bank|interest rates?|rate (hike|cut)|Fed)\b/i], must: ELECTION_RE, take: 40,
    q: [`(election OR elections OR referendum OR vote) (${COUNTRIES}) when:7d`,
      '(election OR elections OR vote OR referendum OR polls) (site:reuters.com OR site:bbc.com OR site:aljazeera.com OR site:france24.com OR site:dw.com OR site:theguardian.com OR site:politico.eu OR site:euronews.com OR site:apnews.com OR site:asia.nikkei.com OR site:scmp.com OR site:japantimes.co.jp) when:7d'] },
  { id: 'uschina', name: '미·중 관계', q: '("US-China" OR "U.S.-China" OR "Xi Jinping" OR Beijing tariffs) when:3d' },
  { id: 'ukraine', name: '우크라이나 전쟁', q: '(Ukraine OR Zelensky OR Kremlin OR Putin) when:2d' },
  { id: 'mideast', name: '중동', q: '(Israel OR Gaza OR Iran OR Lebanon OR "Middle East") when:2d' },
  { id: 'asia', name: '일본·대만·아시아', q: '(Japan OR Tokyo OR Taiwan OR "Southeast Asia" OR India) when:3d' },
  { id: 'europe', name: '유럽', q: '("European Union" OR Brussels OR NATO OR Macron OR Merz OR Starmer) when:2d' },
  { id: 'economy', name: '세계 경제·금리', q: '("Federal Reserve" OR "interest rates" OR inflation OR "oil prices" OR "global economy" OR tariffs) when:2d' },
];

const decode = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]) : ''; };

export async function rss(q, lang) {
  const loc = lang === 'ko' ? 'hl=ko&gl=KR&ceid=KR:ko' : 'hl=en-US&gl=US&ceid=US:en';
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&${loc}`;
  let text = '';
  for (let i = 0; i < 2 && !text; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': lang === 'ko' ? 'ko-KR,ko;q=0.9' : 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      text = await r.text();
    } catch (e) { if (i === 1) throw e; }
  }
  const out = [];
  for (const m of text.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const raw = m[1];
    const src = tag(raw, 'source');
    const host = ((raw.match(/<source url="([^"]+)"/) || [])[1] || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '');
    let title = tag(raw, 'title');
    if (src && title.endsWith(` - ${src}`)) title = title.slice(0, -(src.length + 3)).trim();
    const pub = new Date(tag(raw, 'pubDate'));
    if (!title || isNaN(pub)) continue;
    out.push({ title, link: tag(raw, 'link'), source: src, host, publishedAt: pub.toISOString() });
  }
  return out;
}

// 모음·라이브 블로그 표지 정리 · 거의 같은 제목 제거
export const isJunk = (t) => t.split(/\s+/).length < 4 || /\b(PR Newswire|Business Wire|Press Release|Sponsored)\b/i.test(t);
export function dedupe(list, sim = 0.8) {
  const kept = [];
  for (const x of list) {
    const w = words(x.title);
    if (kept.some((k) => k.w && wdice(k.w, w) >= sim)) continue;
    kept.push({ ...x, w });
  }
  return kept.map(({ w, ...x }) => x);
}

export function asForeign(x) {
  const m = majorOf(x.host);
  return {
    title: x.title, link: x.link, publishedAt: x.publishedAt, outlet: x.source,
    outletKo: m?.ko || x.source, country: m?.country || '', paywall: !!m?.paywall, major: !!m,
    type: articleType(x.title), lang: 'en',
  };
}

// 같은 사건 묶기 (해외 토픽 안에서)
function cluster(items) {
  const cs = [];
  for (const it of items) {
    const w = words(it.title);
    const c = cs.find((k) => k.ws.reduce((a, x) => a + wdice(x, w), 0) / k.ws.length >= 0.3);
    if (c) { c.items.push(it); c.ws.push(w); } else cs.push({ items: [it], ws: [w] });
  }
  return cs.map((c) => ({ items: c.items, outlets: [...new Set(c.items.map((x) => x.outlet))] }));
}

/** 해외 토픽 수집: 주제별 주요 매체 기사, 사건별로 묶고 제목 번역 */
export async function collectGlobal() {
  const errors = [];
  const feeds = await Promise.allSettled(TOPICS.map(async (t) => {
    const qs = [t.q].flat();
    const got = await Promise.allSettled(qs.map((q) => rss(q, 'en')));
    if (got.every((g) => g.status === 'rejected')) throw new Error('feed');
    const seen = new Set();
    return got.flatMap((g) => (g.status === 'fulfilled' ? g.value : [])).filter((x) => !seen.has(x.title) && seen.add(x.title));
  }));
  const topics = TOPICS.map((t, i) => {
    if (feeds[i].status === 'rejected') { errors.push(`global:${t.id}`); return { ...t, clusters: [], count: 0 }; }
    const cutoff = Date.now() - (t.days || 4) * 86400000;
    const list = dedupe(feeds[i].value
      .filter((x) => majorOf(x.host) && Date.parse(x.publishedAt) > cutoff && !isJunk(x.title)
        && ![t.exclude || []].flat().some((re) => re.test(x.title)) && !(t.must && !t.must.test(x.title)))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))).slice(0, t.take || 30).map(asForeign);
    const clusters = cluster(list)
      .sort((a, b) => b.outlets.length - a.outlets.length || b.items[0].publishedAt.localeCompare(a.items[0].publishedAt))
      .slice(0, t.keep || 10);
    return { id: t.id, name: t.name, note: t.note || '', clusters, count: clusters.reduce((n, c) => n + c.items.length, 0) };
  });
  // 여러 주제에 같은 기사가 걸리면 앞 주제에만 남긴다
  const seen = new Set();
  for (const t of topics) {
    for (const c of t.clusters) c.items = c.items.filter((x) => !seen.has(x.link) && seen.add(x.link));
    t.clusters = t.clusters.filter((c) => c.items.length);
    t.count = t.clusters.reduce((n, c) => n + c.items.length, 0);
  }
  const all = topics.flatMap((t) => t.clusters.flatMap((c) => c.items));
  // 사진: 사건 대표 기사부터 원문 og:image를 읽는다 (링크도 언론사 원문 주소로 바뀐다)
  const heads = topics.flatMap((t) => t.clusters.map((c) => c.items[0]));
  const rest = all.filter((x) => !heads.includes(x));
  const [ko] = await Promise.all([
    translateTitles(all.map((x) => x.title), { budgetMs: 20000 }).catch(() => new Map()),
    enrichPhotos([...heads, ...rest], { limit: 14, deadline: 22000 }).catch(() => 0),
  ]);
  for (const x of all) { x.titleKo = ko.get(x.title) || null; delete x.summary; delete x.imageFrom; }
  for (const t of topics) for (const c of t.clusters) {
    // 사진이 있는 기사를 사건의 대표로 올린다 (같은 사건 안에서만)
    const j = c.items.findIndex((x) => x.image);
    if (j > 0 && c.items[0].image == null) c.items.unshift(c.items.splice(j, 1)[0]);
  }
  if (all.length && !ko.size) errors.push('translate:all');
  return { generatedAt: new Date().toISOString(), topics, outlets: new Set(all.map((x) => x.outlet)).size, errors };
}

// 한국어 검색어 → 영어 (해외 기사 검색용)
async function toEnglish(q) {
  const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=ko&tl=en&dt=t&q=${encodeURIComponent(q)}`,
    { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return (j?.[0] || []).map((s) => s?.[0] || '').join('').trim();
}

/** 실시간 기사 검색: 국내 최근 7일 + 해외 주요 매체 최근 7일 */
export async function searchNews(raw) {
  const q = String(raw || '').replace(/[<>"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (q.length < 2) return { q, qEn: '', domestic: [], foreign: [] };
  const hangul = /[가-힣]/.test(q);
  const qEnP = hangul ? toEnglish(q).catch(() => '') : Promise.resolve(q);
  const [dom, qEn] = await Promise.all([rss(`${q} when:7d`, 'ko').catch(() => null), qEnP]);
  let foreign = [];
  if (qEn) {
    const en = await rss(`${qEn} when:7d`, 'en').catch(() => null);
    if (en) {
      const fresh = en.filter((x) => !isJunk(x.title)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
      const major = fresh.filter((x) => majorOf(x.host));
      const rest = fresh.filter((x) => !majorOf(x.host));
      foreign = dedupe([...major, ...(major.length < 10 ? rest : [])]).slice(0, 24).map(asForeign);
      const ko = await translateTitles(foreign.map((x) => x.title), { budgetMs: 8000 }).catch(() => new Map());
      for (const x of foreign) x.titleKo = ko.get(x.title) || null;
    }
  }
  const seenKo = new Set();
  const norm = (t) => t.replace(/\[[^\]]*\]|[^가-힣a-zA-Z0-9]/g, '').slice(0, 24);
  const domestic = dom ? dom.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .filter((x) => { const k = norm(x.title); return k && !seenKo.has(k) && seenKo.add(k); }).slice(0, 30)
    .map((x) => ({ title: x.title, link: x.link, source: x.source, publishedAt: x.publishedAt })) : null;
  // 사진: 해외 상위 12건 · 국내 상위 12건만 원문 대표 사진을 읽는다 (응답 지연을 6초 안으로)
  const pics = [...foreign.slice(0, 12), ...(domestic || []).slice(0, 12)];
  await enrichPhotos(pics, { limit: 12, deadline: 6000 }).catch(() => 0);
  for (const x of [...foreign, ...(domestic || [])]) { delete x.summary; delete x.imageFrom; }
  return { q, qEn: hangul ? qEn : '', domestic: domestic || [], foreign, failed: { domestic: !dom, foreign: !qEn } };
}
