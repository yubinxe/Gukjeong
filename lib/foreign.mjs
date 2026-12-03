// 세계가 본 한국: 해외 언론의 대한민국·북한·한반도 관련 보도를 모은다
// 출처는 Google 뉴스 영어판 RSS(매체 지정 검색). 제목·매체·시각·원문 링크만 저장하고 본문은 가져오지 않는다.
// 유료 기사도 제목과 링크만 표시하며 접근 제한을 우회하지 않는다.

import { translateTitles } from './translate.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

// 매체 정보: 공개된 소유·운영 형태만 적는다. 정치 성향은 판정하지 않는다
export const FOREIGN = [
  { site: 'reuters.com', bloc: '유럽', name: 'Reuters', ko: '로이터', country: '영국', kind: '통신', owner: '톰슨 로이터(상장사) 소유' },
  { site: 'apnews.com', bloc: '미국', name: 'AP', ko: 'AP통신', country: '미국', kind: '통신', owner: '미국 언론사들이 회원인 비영리 협동조합' },
  { site: 'france24.com', bloc: '유럽', name: 'France 24', ko: '프랑스24(AFP 전재 포함)', country: '프랑스', kind: '방송', owner: '프랑스 공영 국제방송 그룹(France Médias Monde)' },
  { site: 'bbc.com', bloc: '유럽', name: 'BBC', ko: 'BBC', country: '영국', kind: '방송', owner: '영국 공영방송(수신료 재원)' },
  { site: 'ft.com', bloc: '유럽', name: 'Financial Times', ko: '파이낸셜타임스', country: '영국', kind: '경제지', owner: '닛케이(일본) 소유', paywall: true },
  { site: 'bloomberg.com', bloc: '미국', name: 'Bloomberg', ko: '블룸버그', country: '미국', kind: '경제지', owner: '블룸버그 L.P.(비상장) 소유', paywall: true },
  { site: 'asia.nikkei.com', bloc: '일본', name: 'Nikkei Asia', ko: '닛케이아시아', country: '일본', kind: '경제지', owner: '닛케이(일본경제신문사) 발행', paywall: true },
  { site: 'nytimes.com', bloc: '미국', name: 'The New York Times', ko: '뉴욕타임스', country: '미국', kind: '종합지', owner: '뉴욕타임스 컴퍼니(상장사)', paywall: true },
  { site: 'wsj.com', bloc: '미국', name: 'The Wall Street Journal', ko: '월스트리트저널', country: '미국', kind: '경제지', owner: '뉴스코프 소유', paywall: true },
  { site: 'theguardian.com', bloc: '유럽', name: 'The Guardian', ko: '가디언', country: '영국', kind: '종합지', owner: '스콧 트러스트 소유' },
  { site: 'aljazeera.com', bloc: '중동', name: 'Al Jazeera', ko: '알자지라', country: '카타르', kind: '방송', owner: '카타르 정부 출연 재원' },
  { site: 'scmp.com', bloc: '중화권', name: 'South China Morning Post', ko: '사우스차이나모닝포스트', country: '홍콩(중국)', kind: '종합지', owner: '알리바바 그룹 소유' },
  { site: 'english.kyodonews.net', bloc: '일본', name: 'Kyodo News', ko: '교도통신', country: '일본', kind: '통신', owner: '일본 언론사들이 회원인 비영리 사단법인' },
  { site: 'dw.com', bloc: '유럽', name: 'DW', ko: '도이체벨레', country: '독일', kind: '방송', owner: '독일 연방 재원 공영 국제방송' },
];

// 매체 소속 권역 (화면 분류: 미국·유럽·중동·일본·중화권)
export const BLOCS = ['미국', '유럽', '중동', '일본', '중화권'];

// 기사가 아닌 것: 주제 모음 페이지(짧은 고유명사 나열)와 기업 보도자료
export function isNonArticle(title) {
  const w = title.trim().split(/\s+/);
  if (w.length <= 5 && w.every((x) => /^[A-Z0-9‘'“"(]/.test(x)) && !/[:?!]/.test(title)) return true;
  if (/\bAnnounces\b|\bPress Release\b|\bPR Newswire\b|\bBusiness Wire\b/i.test(title)) return true;
  return false;
}

// 지역 분류는 제목 기준. 본문에만 한국이 나오는 기사는 넣지 않는다
const NK = /\bN\. ?Korea|\bNorth Korea|\bPyongyang|\bKim Jong[- ]Un|\bDPRK\b|\bNorth Korean/i;
const SK = /\bS\. ?Korea|\bSouth Korea|\bSeoul\b|\bSouth Korean|\bLee Jae[- ]?myung|\bKospi\b|\bBank of Korea|\bSamsung\b|\bSK Hynix|\bHyundai\b|\bLG (Electronics|Energy|Chem)|\bBusan\b|\bKorean won\b/i;
const PEN = /\bKorean Peninsula|\binter-Korean|\bboth Koreas|\bthe Koreas\b|\bDMZ\b|\bDemilitari[sz]ed Zone/i;
const KOREA = /\bKorea\b|\bKorean\b/i;

// 남북이 함께 나오면 제목에서 먼저 나온 쪽을 주제로 보고, 다른 쪽은 '함께 언급'으로 남긴다.
// 한반도는 남북 관계·비무장지대처럼 한반도 전체를 다루는 표현이 있을 때만
export function classifyRegion(title) {
  if (PEN.test(title) || /\bNorth and South Korea|\bSouth and North Korea/i.test(title)) return '한반도';
  const nk = title.search(NK), sk = title.search(SK);
  if (nk >= 0 && (sk < 0 || nk < sk)) return '북한';
  if (sk >= 0) return '대한민국';
  if (KOREA.test(title)) return '대한민국';
  return null;
}
export function alsoMentions(title, region) {
  if (region === '대한민국' && NK.test(title)) return '북한';
  if (region === '북한' && SK.test(title)) return '대한민국';
  return '';
}

// 기사 유형: 제목에 드러난 표지만 사용 (본문 미분석)
export function articleType(title) {
  if (/\b(opinion|editorial|comment|column|op-ed|letters?)\b\s*[|:–-]|^\s*(opinion|editorial|comment)\b|\| Opinion|The Big Read|Lex\b/i.test(title)) return '의견';
  if (/\b(analysis|explainer|explained|what to know|why .* matters|in charts|deep dive|the big take)\b/i.test(title)) return '분석';
  if (/\b(live|as it happened)\b[: ]/i.test(title)) return '실시간';
  if (/\b(podcast|video|watch|photos?)\b\s*[|:–-]/i.test(title)) return '영상·사진';
  return '보도';
}

const decode = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]) : ''; };

async function get(url) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) { if (i === 1) throw e; }
  }
}

// 영어 제목 비교용 낱말 집합 (불용어 제외)
const STOP = new Set('the a an of to in on for and or with at by from as is are was were be its it this that after over amid into says say said could would will may new us u.s. south north korea korean koreas seoul'.split(' '));
export const words = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w)));
export const wdice = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size); };

export async function collectForeign() {
  const cutoff = Date.now() - 3 * 86400000;
  const feeds = await Promise.allSettled(FOREIGN.map((o) =>
    get(`https://news.google.com/rss/search?q=${encodeURIComponent(`("South Korea" OR Seoul OR "North Korea" OR Pyongyang OR Korean) site:${o.site} when:3d`)}&hl=en-US&gl=US&ceid=US:en`)));
  const items = [];
  const errors = [];
  const seen = new Set();
  FOREIGN.forEach((o, i) => {
    if (feeds[i].status === 'rejected') { errors.push(`foreign:${o.site}`); return; }
    for (const m of feeds[i].value.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const raw = m[1];
      const src = tag(raw, 'source');
      let title = tag(raw, 'title');
      if (src && title.endsWith(` - ${src}`)) title = title.slice(0, -(src.length + 3));
      title = title.replace(/\s+-\s+(Reuters|AP News|BBC|Financial Times|Bloomberg(\.com)?|Nikkei Asia|France 24|The New York Times|WSJ|The Guardian|Al Jazeera|South China Morning Post|Kyodo News|DW(.com)?)$/i, '').trim();
      const pub = new Date(tag(raw, 'pubDate'));
      if (!title || isNaN(pub) || pub < cutoff) continue;
      const region = classifyRegion(title);
      if (!region) continue; // 제목에 한국 관련어가 없으면 제외
      if (isNonArticle(title)) continue; // 주제 모음 페이지·보도자료 제외
      const key = `${o.site}|${title.toLowerCase().slice(0, 60)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        title, link: tag(raw, 'link'), outlet: o.name, outletKo: o.ko, country: o.country, bloc: o.bloc, kind: o.kind,
        owner: o.owner, paywall: !!o.paywall, region, also: alsoMentions(title, region), type: articleType(title), lang: 'en', publishedAt: pub.toISOString(),
      });
    }
  });
  items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  // 제목 한국어 번역 (기계 번역, 화면에 '기계 번역'으로 표시)
  const ko = await translateTitles(items.map((x) => x.title)).catch(() => new Map());
  for (const x of items) x.titleKo = ko.get(x.title) || null;
  if (items.length && !ko.size) errors.push('translate:all');
  return { items, errors, outlets: FOREIGN.map(({ site, ...rest }) => rest) };
}

// 해외 기사끼리 같은 사건 묶기 (평균 유사도, 다른 매체의 같은 제목은 재배포로 표시)
export function clusterForeign(items) {
  const clusters = [];
  for (const it of items) {
    const w = words(it.title);
    const c = clusters.find((k) => k.ws.reduce((a, x) => a + wdice(x, w), 0) / k.ws.length >= 0.32);
    if (c) { c.items.push(it); c.ws.push(w); } else clusters.push({ items: [it], ws: [w] });
  }
  return clusters.map((c) => {
    // 독립 보도 수: 서로 거의 같은 제목(유사도 0.8 이상)은 하나로 센다
    const groups = [];
    const firstOf = new Set([...new Map(c.items.map((x, i) => [x.outlet, i])).values()]); // 매체당 한 건만
    for (const [i, it] of c.items.entries()) {
      if (!firstOf.has(i)) continue;
      const g = groups.find((gr) => gr.some((j) => wdice(c.ws[j], c.ws[i]) >= 0.8));
      if (g) g.push(i); else groups.push([i]);
    }
    return { items: c.items, independent: groups.length, outlets: [...new Set(c.items.map((x) => x.outlet))] };
  });
}
