// 국정 한눈에: 공개 RSS·시세를 모아 대시보드 데이터를 만든다
// 의존성 없음 (Node 18+ 내장 fetch). Vercel 함수(api/dashboard.js)와 로컬 스크립트가 함께 사용
import { normalizeOutlet, outletRank, outletType } from './outlets.mjs';
import { enrichPhotos } from './photos.mjs';
import { collectForeign, clusterForeign } from './foreign.mjs';
import { crossReference } from './xref.mjs';
import { collectPolicy, extractPeople } from './policy.mjs';
import { collectBok } from './bok.mjs';
import { collectEcos } from './ecos.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

// 뉴스 섹션: 위에서부터 우선 배정 (중복 기사는 먼저 나온 섹션에만 남김)
// group: 국정 / 경제. bing: 사진·요약을 찾을 Bing 검색어 (여러 개일수록 사진이 많이 붙는다)
const SECTIONS = [
  { id: 'president', group: '국정', name: '대통령 동정', q: '"이재명 대통령" when:2d', bing: ['이재명 대통령', '李대통령', '대통령 청와대'], limit: 14, must: /대통령|李|이재명/ },
  { id: 'office', group: '국정', name: '대통령실', q: '대통령실 (브리핑 OR 대변인 OR 수석) when:2d', bing: ['청와대 대변인', '대통령실 수석'], limit: 10, must: /대통령실|대변인|수석|브리핑|대통령|李|비서실|청와대/ },
  { id: 'policy', group: '국정', name: '정부 정책', q: 'site:korea.kr when:3d', bing: ['정부 정책 발표', '국무총리', '장관 발표'], limit: 12 },
  { id: 'cabinet', group: '국정', name: '국무회의·국회', q: '(국무회의 OR 국회 본회의 OR 법안 통과) when:2d', bing: ['국회 본회의', '국무회의'], limit: 10 },
  { id: 'diplomacy', group: '국정', name: '외교·안보', q: '(정상회담 OR 외교부 OR 국방부 OR 한미 OR 북한 OR 합참) when:2d', bing: ['한미 외교', '국방부', '정상회담', '북한 미사일'], limit: 10 },
  { id: 'welfare', group: '국정', name: '생활·복지', q: '(복지 OR 지원금 OR 청년정책 OR 일자리 정책) when:2d', bing: ['복지 정책', '청년 지원'], limit: 10 },
  { id: 'economy', group: '경제', name: '경제 정책·물가', q: '(경제정책 OR 물가 OR 기획재정부 OR 소비자물가 OR 고용) when:2d', bing: ['경제 정책', '물가 상승', '기획재정부'], limit: 10 },
  { id: 'finance', group: '경제', name: '증시·금융', q: '(코스피 OR 증시 OR 기준금리 OR 한국은행 OR 환율) when:2d', bing: ['코스피 증시', '한국은행 금리', '환율'], limit: 10 },
  { id: 'realestate', group: '경제', name: '부동산', q: '(부동산 OR 아파트값 OR 주택공급 OR 전셋값) when:2d', bing: ['부동산 아파트', '주택 공급', '전세'], limit: 10 },
  { id: 'industry', group: '경제', name: '산업·기업', q: '(반도체 OR 수출 OR 삼성전자 OR SK하이닉스 OR 현대차) when:2d', bing: ['반도체 수출', '삼성전자', '현대차'], limit: 10 },
];

// 사진·요약은 Bing 뉴스 RSS에서 같은 사안의 기사를 찾아 붙인다 (Google 뉴스 RSS에는 사진이 없음)
function parseBing(xml) {
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const raw = m[1];
    const img = tag(raw, 'News:Image');
    const title = tag(raw, 'title');
    if (!title) continue;
    let url = tag(raw, 'link');
    try { url = new URL(url).searchParams.get('url') || url; } catch {}
    const pub = new Date(tag(raw, 'pubDate'));
    const outlet = normalizeOutlet(tag(raw, 'News:Source'), url);
    if (outlet.foreign) continue;
    out.push({
      title: typeset(title.replace(/^\s*[\[【(]\s*(속보|종합|포토|사진|영상|그래픽|보도자료|1보|2보|3보)\s*[\]】)]\s*/, '').replace(/\s*\((종합|종합\d보)\)\s*$/, '').trim()), link: url, source: outlet.name, known: outlet.known, major: outlet.major, portal: outlet.portal,
      publishedAt: isNaN(pub) ? '' : pub.toISOString(), summary: tag(raw, 'description'),
      image: img ? `${img.replace(/^http:/, 'https:')}&w=640&h=400&c=7` : '',
      g: grams(title),
    });
  }
  return out;
}

// 도박·광고성 스팸 제목 차단
const SPAM = /토토|먹튀|카지노|바카라|슬롯|홀덤|파워볼|사설\s?놀이터|메이저\s?사이트|플레이\s?게임|게임 비교|보증업체|코인 리딩|리딩방/;

// 시세: Yahoo Finance chart API
const MARKETS = [
  { id: 'kospi', group: '국내 증시', name: '코스피', symbol: '^KS11', digits: 2 },
  { id: 'kosdaq', group: '국내 증시', name: '코스닥', symbol: '^KQ11', digits: 2 },
  { id: 'samsung', group: '국내 증시', name: '삼성전자', symbol: '005930.KS', digits: 0, unit: '원' },
  { id: 'hynix', group: '국내 증시', name: 'SK하이닉스', symbol: '000660.KS', digits: 0, unit: '원' },
  { id: 'usdkrw', group: '환율', name: '원/달러', symbol: 'KRW=X', digits: 1, unit: '원' },
  { id: 'jpykrw', group: '환율', name: '원/100엔', symbol: 'JPYKRW=X', digits: 1, unit: '원', scale: 100 },
  { id: 'eurkrw', group: '환율', name: '원/유로', symbol: 'EURKRW=X', digits: 1, unit: '원' },
  { id: 'sp500', group: '해외·원자재', name: 'S&P 500', symbol: '^GSPC', digits: 2, note: '미국' },
  { id: 'nasdaq', group: '해외·원자재', name: '나스닥', symbol: '^IXIC', digits: 2, note: '미국' },
  { id: 'us10y', group: '해외·원자재', name: '미 국채 10년', symbol: '^TNX', digits: 3, unit: '%' },
  { id: 'wti', group: '해외·원자재', name: 'WTI', symbol: 'CL=F', digits: 2, unit: '달러', note: '배럴당' },
  { id: 'gold', group: '해외·원자재', name: '금', symbol: 'GC=F', digits: 1, unit: '달러', note: '온스당' },
];

const STOPWORDS = new Set(`대통령 이재명 정부 정책 브리핑 대통령실 뉴스 기자 오늘 내일 어제 관련 위해 대한 통해 이번 지난 올해 내년 한국 대한민국
있다 없다 했다 한다 된다 것으로 등의 위한 대해 따른 이후 앞서 이어 최근 속보 단독 종합 사진 영상 포토 인터뷰 칼럼 사설 보도자료 정책브리핑
키워드 그래픽 다시 인식 마련 마련하라 철저히 철저 엄중 아냐 함께 없이 아닌 하는 해야 만나 제안 오전 오후 첫날 만에 이상 이하 가운데 가장
모든 우리 국민 발표 진행 개최 예정 추진 강조 당부 지시 계획 밝혀 밝혔다 말했다 했다며 이재명의 뚫은 넘어 위한 대한 따라 통한 놓고 두고 향해 나선 맞나 될까 있는 없는 하나
통과 조사 확대 의원 국회 촉구 개정안 법안 대표발의 발의 관계자 정치 이유 문제 상황 결국 사실 입장 주장 요구 지적 우려 전망 분석 기대 대응 개선 지원 방안 결정 논의 검토 시작 마무리 본격 성공 공개 공식 목소리 현장 국가 부부 첫발 시험대 새 변수
안돼 안된다 돼선 안 흔들림 흔들림없이 없이 같이 아냐 말라 하라 해라 된다 될 할 주재 참석 방문 면담 만드 만든 만들어 보여 나와 들어
선정 기반 전략 모색 강화 운영 참여 실시 개최 지정 협력 협약 체결 추가 최대 최초 역대 규모 본격화 가능성 필요 효과 성과 과제 현황 대상 기준 제도 사업 공모 모집 신청 접수 시행 도입 마련 점검 강조 주문 당부 대책 조치 방침 확인 결정 나서 내놓 이어가 이달 다음달 지난달 하반기 상반기 서울 초과 상승 하락 시민 주민 주의 위해 대해 통해 연속 시대 발언 경기 관련해 사설 칼럼`.split(/\s+/));
const JOSA = /(으로써|으로서|에서는|에게서|까지는|이라는|이라고|라는|라고|에서|에게|까지|부터|으로|하고|이며|이고|와의|과의|에는|에도|은|는|이|가|을|를|에|의|도|로|와|과|만|께)$/;

// 조사처럼 보이지만 단어 자체의 일부인 어미 (예: 본회의, 물가, 합의)
const KEEP = /(회의|논의|합의|협의|주의|정의|국가|평가|참가|증가|추가|물가|원가|단가|대가|전문가|작가|제도|태도|지도|학교|효과|결과|없이|같이|흔들림없이)$/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, type = 'text', tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' }, signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return type === 'json' ? await res.json() : await res.text();
    } catch (e) {
      if (i === tries - 1) throw new Error(`${url} -> ${e.message}`);
      await sleep(600 * (i + 1));
    }
  }
}

const decode = (s = '') =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, '').trim();

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : '';
};

// 제목 비교용 정규화 키 (공백/기호 제거, 앞 30자)
const titleKey = (t) => t.replace(/\[[^\]]*\]/g, '').replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, 30);

// 제목 문장부호를 지면 표기로: 곧은 따옴표·백틱은 둥근 따옴표로, 마침표 셋은 말줄임표로
function typeset(t) {
  return t
    .replace(/`([^`]*)`/g, '‘$1’')
    .replace(/"([^"]*)"/g, '“$1”')
    .replace(/(^|[\s(\[·…])'([^']*)'/g, '$1‘$2’')
    .replace(/\.{3}|‥|·{3}/g, '…')
    .replace(/\s{2,}/g, ' ');
}

function parseRss(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const raw = m[1];
    let title = tag(raw, 'title');
    const sourceText = tag(raw, 'source');
    const sourceUrl = (raw.match(/<source[^>]*url="([^"]+)"/) || [])[1];
    if (sourceText && title.endsWith(` - ${sourceText}`)) title = title.slice(0, -(sourceText.length + 3));
    // 속보·종합 같은 편집 꼬리표는 정보가 아니므로 덜어 낸다 (단독은 의미가 있어 남김)
    title = title.replace(/^\s*[\[【(]\s*(속보|종합|포토|사진|영상|그래픽|보도자료|1보|2보|3보)\s*[\]】)]\s*/, '').replace(/\s*\((종합|종합\d보)\)\s*$/, '').trim();
    const pub = new Date(tag(raw, 'pubDate'));
    if (!title || isNaN(pub)) continue;
    const outlet = normalizeOutlet(sourceText, sourceUrl);
    if (outlet.foreign) continue; // 정체를 확인할 수 없는 해외·개인 사이트는 싣지 않는다
    items.push({ title: typeset(title), link: tag(raw, 'link'), source: outlet.name, known: outlet.known, major: outlet.major, portal: outlet.portal, publishedAt: pub.toISOString() });
  }
  return items;
}

// 제목을 낱말 목록으로. 버려지는 낱말 자리는 null로 남겨, 원문에서 실제로 붙어 있던 낱말끼리만 구로 묶이게 한다
function rawTokens(title) {
  return title.replace(/\[[^\]]*\]/g, ' ').replace(/[^가-힣a-zA-Z0-9\s]/g, ' | ').split(/\s+/).filter(Boolean)
    // 동사·형용사의 관형형(깊어지는, 커지는, 요구하는)은 키워드가 아니다
    .map((w) => (/(지|하|되|리|기|우|오|추|키)는$|[해돼]진$/.test(w) ? '' : w))
    .map((w) => (w.length >= 3 && !KEEP.test(w) ? w.replace(JOSA, '') : w))
    .map((w) => (w.length >= 2 && !/^\d+$/.test(w) && !STOPWORDS.has(w) ? w : null));
}
function tokenList(title) {
  const raw = rawTokens(title);
  const out = raw.filter(Boolean);
  out.pairs = raw.slice(1).flatMap((w, i) => (w && raw[i] ? [`${raw[i]} ${w}`] : []));
  return out;
}
const tokens = (title) => new Set(rawTokens(title).filter(Boolean));

// 두 제목이 같은 사건을 다루는지: 공통 인물명을 뺀 글자 2-gram 유사도(Dice)로 판정
// 표현이 조금 달라도("철저 조사 지시" / "철저한 조사·대책 마련") 같은 기사로 묶인다
function grams(title) {
  // 인물명과 상투구(본회의 통과, 대표발의 등)는 서로 다른 사안끼리도 겹치므로 비교에서 뺀다
  const s = title.replace(/\[[^\]]*\]/g, '')
    .replace(/이재명|대통령|李|속보|종합|단독|국회|본회의|통과|개정안|대표발의|발의|의원|법안|일부개정법률안/g, '')
    .replace(/[^가-힣a-zA-Z0-9]/g, '');
  const g = new Set();
  for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2));
  return g;
}
function dice(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return (2 * n) / (a.size + b.size);
}
// 묶음 전체와의 평균 유사도로 판정한다. 한 기사와만 닮았다고 붙이면
// 두 사안을 함께 다룬 기사 하나가 다리가 되어 서로 다른 사안이 한 묶음으로 엉킨다
function belongs(story, g) {
  const sims = story._gs.map((x) => dice(x, g));
  const mean = sims.reduce((s, v) => s + v, 0) / sims.length;
  return mean >= 0.22 || (sims.length < 3 && Math.max(...sims) >= 0.35);
}

async function collectNews() {
  // 피드는 병렬로 받고, 중복 판정은 섹션 우선순위대로 순차 처리
  const bingQueries = [...new Set(SECTIONS.flatMap((s) => s.bing))];
  const [feeds, bingFeeds] = await Promise.all([
    Promise.allSettled(SECTIONS.map((s) =>
      get(`https://news.google.com/rss/search?q=${encodeURIComponent(s.q)}&hl=ko&gl=KR&ceid=KR:ko`))),
    Promise.allSettled(bingQueries.map((q) =>
      get(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setlang=ko-KR&cc=KR&count=30`, 'text', 1))),
  ]);
  // Bing 기사는 사진을 지닌 채로 같은 묶음 과정에 들어간다 (질의 → 기사 목록)
  const bingBy = new Map(bingQueries.map((q, i) => [q, bingFeeds[i].status === 'fulfilled' ? parseBing(bingFeeds[i].value) : []]));
  const bingPool = [...bingBy.values()].flat();
  const kept = []; // 전체 섹션 공통: 이미 배정된 대표 기사
  const sections = [];
  const errors = [];
  SECTIONS.forEach((s, i) => {
    const items = [];
    if (feeds[i].status === 'rejected') {
      errors.push(`news:${s.id}`);
      sections.push({ id: s.id, group: s.group, name: s.name, items });
      return;
    }
    const cutoff = Date.now() - 2.5 * 86400000;
    const fresh = [...parseRss(feeds[i].value), ...s.bing.flatMap((q) => bingBy.get(q) || []).filter((b) => b.publishedAt && Date.parse(b.publishedAt) > cutoff)]
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    for (const it of fresh) {
      if (titleKey(it.title).length < 6 || SPAM.test(it.title)) continue;
      if (s.must && !s.must.test(it.title)) continue;
      const g = grams(it.title);
      const twin = kept.find((k) => titleKey(k.title) === titleKey(it.title) || belongs(k, g));
      if (twin) {
        // 같은 사건의 다른 보도: 묶음에 넣고, 변형 제목도 이후 비교 대상에 포함.
        // 같은 매체의 같은 기사가 Google과 Bing에서 두 번 들어오면 한 번만 센다
        twin._gs.push(g);
        if (!twin._members.some((m) => m.source === it.source && (titleKey(m.title) === titleKey(it.title) || dice(grams(m.title), g) >= 0.6))) twin._members.push(it);
        continue;
      }
      const item = { ...it, _tk: tokens(it.title), _gs: [g], _members: [it], _section: s.id };
      kept.push(item);
      items.push(item);
    }
    sections.push({ id: s.id, group: s.group, name: s.name, items });
  });
  mergeClusters(kept, sections);
  kept.splice(0, kept.length, ...kept.filter((k) => !k._merged));
  repUse.clear();
  [...kept].sort((a, b) => b._members.length - a._members.length).forEach(finalizeStory);
  for (const k of kept) attachPhoto(k, bingPool);
  // 분야별로 고를 때 사진이 있는 사안과 여러 언론이 다룬 사안을 앞세우고, 화면에는 다시 최신순으로
  const H = 3600000;
  const weight = (it) => Date.parse(it.publishedAt) + (it.image ? 4 * H : 0) + Math.min(it.related.length, 10) * H;
  sections.forEach((sec, i) => {
    // 잘라 내기 전 전체 규모를 남겨 보도량 집계가 화면 표시 개수에 묶이지 않게 한다
    sec.totalStories = sec.items.length;
    sec.totalArticles = sec.items.reduce((a, it) => a + 1 + it.related.length, 0);
    sec.items = sec.items.sort((a, b) => weight(b) - weight(a)).slice(0, SECTIONS[i].limit)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  });
  if (process.env.DEBUG_PHOTOS) console.error(`bing pool ${bingPool.length}, with image ${bingPool.filter((b) => b.image).length}`);
  // 점검용: DEBUG_CLUSTERS=1 node scripts/collect.mjs 로 큰 묶음의 구성 제목을 확인
  if (process.env.DEBUG_CLUSTERS) {
    for (const k of kept.filter((x) => x._members.length > 5)) {
      console.error(`\n[${k._members.length}] ${k.title}\n  ${k._members.map((m) => m.title).join('\n  ')}`);
    }
  }
  // 보도 흐름 통계 (포털 재전송 제외): 지난 24시간, 3시간 안의 기사 수
  const now = Date.now();
  const seen = new Set();
  const members = kept.flatMap((k) => k._members).filter((m) => {
    const key = `${m.source}|${titleKey(m.title)}`;
    if (m.portal || !m.publishedAt || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // 시간대별 흐름도 묶기 전 개별 기사 시각으로 센다 (0 = 23시간 전, 23 = 지금)
  const hours = Array.from({ length: 24 }, () => 0);
  for (const m of members) {
    const age = Math.floor((now - Date.parse(m.publishedAt)) / 3600000);
    if (age >= 0 && age < 24) hours[23 - age]++;
  }
  const stats = {
    h24: members.filter((m) => now - Date.parse(m.publishedAt) < 24 * 3600000).length,
    h3: members.filter((m) => now - Date.parse(m.publishedAt) < 3 * 3600000).length,
    outlets: new Set(members.map((m) => m.source)).size,
    hours,
  };
  // 출처 실사: 수집 단계의 매체별 기사 수와, 연합뉴스 제목을 거의 그대로 쓴 다른 매체 기사(재배포 추정)
  const collected = {};
  for (const m of members) collected[m.source] = (collected[m.source] || 0) + 1;
  const portalCount = kept.flatMap((k) => k._members).filter((m) => m.portal).length;
  let reuse = 0, reuseYonhap = 0, independentTotal = 0;
  for (const k of kept) {
    const plain = k._members.filter((m) => !m.portal);
    const yon = plain.filter((m) => m.source === '연합뉴스').map((m) => grams(m.title));
    for (const m of plain) {
      const g = grams(m.title);
      const dup = plain.some((o) => o !== m && o.source !== m.source && o.publishedAt <= m.publishedAt && dice(grams(o.title), g) >= 0.8);
      if (dup) reuse++;
      if (m.source !== '연합뉴스' && yon.some((y) => dice(y, g) >= 0.8)) reuseYonhap++;
    }
    independentTotal += k.independent || 1;
  }
  stats.audit = { collected, members: members.length, portalCount, stories: kept.length, reuse, reuseYonhap, independentTotal };
  return { sections, errors, stats, all: kept };
}

const repUse = new Map(); // 대표 매체 사용 횟수 (수집 회차마다 초기화)

// 2차 병합: 표현이 달라 따로 묶인 같은 사안을 합친다.
// 작은 묶음의 제목마다 큰 묶음에서 가장 닮은 제목과의 유사도를 구해 평균이 기준 이상이면 하나로 본다
function mergeClusters(kept, sections) {
  const sorted = [...kept].sort((a, b) => b._members.length - a._members.length);
  for (let i = 0; i < sorted.length; i++) {
    const big = sorted[i];
    if (big._merged) continue;
    for (let j = i + 1; j < sorted.length; j++) {
      const small = sorted[j];
      if (small._merged) continue;
      const avg = small._gs.reduce((a, g) => a + Math.max(...big._gs.map((x) => dice(x, g))), 0) / small._gs.length;
      if (avg < 0.4) continue;
      for (const m of small._members) {
        if (!big._members.some((x) => x.source === m.source && titleKey(x.title) === titleKey(m.title))) big._members.push(m);
      }
      big._gs.push(...small._gs);
      small._merged = true;
    }
  }
  for (const sec of sections) sec.items = sec.items.filter((it) => !it._merged);
}

// 묶음의 대표 기사 고르기: 이름이 확인된 매체의 가장 최근 기사를 앞세우고, 포털은 대표·언론사 수에서 뺀다
function finalizeStory(story) {
  const ms = story._members;
  // 대표 제목: 사실 위주인 통신·방송을 먼저. 없으면 묶음에서 가장 전형적인 제목(다른 제목들과 평균적으로 가장 닮은 것)
  const plain = ms.filter((m) => !m.portal);
  const wire = plain.filter((m) => ['통신', '방송'].includes(outletType(m.source))).sort((a, b) => outletRank(a.source) - outletRank(b.source));
  const medoid = () => {
    const pool = plain.length ? plain : ms;
    let best = pool[0], bestScore = -1;
    for (const m of pool) {
      const g = grams(m.title);
      const s = pool.reduce((a, o) => a + (o === m ? 0 : dice(g, grams(o.title))), 0);
      if (s > bestScore || (s === bestScore && m.known && !best.known)) { bestScore = s; best = m; }
    }
    return best;
  };
  // 같은 매체가 대표로 반복되지 않도록, 앞서 대표로 쓰인 횟수만큼 순위를 낮춘다 (통신·방송 안에서만 바꾸며 사실은 같다)
  const useScore = (m) => (repUse.get(m.source) || 0) * 2 + outletRank(m.source);
  const rep = [...wire].sort((a, b) => useScore(a) - useScore(b))[0] || medoid();
  repUse.set(rep.source, (repUse.get(rep.source) || 0) + 1);
  const others = [...new Set(plain.filter((m) => m.source !== rep.source).map((m) => m.source))];
  // 독립 보도 수: 거의 같은 제목(재배포·전재로 보이는 것)은 하나로 센다
  const groups = [];
  const onePerOutlet = [...new Map(plain.map((m) => [m.source, m])).values()];
  for (const m of onePerOutlet) {
    const g = grams(m.title);
    const hit = groups.find((gr) => gr.some((x) => dice(x, g) >= 0.8));
    if (hit) hit.push(g); else groups.push([g]);
  }
  story.independent = groups.length || 1;
  // 사안의 흐름: 처음 보도된 때, 마지막 보도, 최근 3시간 안에 보도한 매체 수
  const times = ms.map((m) => Date.parse(m.publishedAt));
  const recent3h = new Set(plain.filter((m) => Date.now() - Date.parse(m.publishedAt) < 3 * 3600000).map((m) => m.source)).size;
  const first = [...plain].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))[0] || rep;
  // 사진·요약은 대표 기사에 없으면 묶음 안의 다른 기사에서 가져온다
  const withImg = rep.image ? rep : ms.find((m) => m.image);
  const withSum = rep.summary ? rep : ms.find((m) => m.summary);
  Object.assign(story, {
    title: rep.title, link: rep.link, source: rep.source, known: rep.known && !rep.portal, publishedAt: rep.publishedAt, related: others,
    firstAt: new Date(Math.min(...times)).toISOString(), lastAt: new Date(Math.max(...times)).toISOString(), recent3h,
    image: withImg?.image || '', summary: withSum ? clip(withSum.summary) : '',
    exclusive: ms.some((m) => /^\s*[\[【(]\s*단독\s*[\]】)]/.test(m.title)),
    // 사설·칼럼 등 의견 기사는 사실 보도와 구분해 표시한다
    opinion: /^\s*[\[【(]\s*(사설|칼럼|시론|기고|논단|오피니언|기자수첩|데스크|사내칼럼)[^\]】)]*[\]】)]/.test(rep.title),
    firstSource: first.source, firstAt: first.publishedAt || new Date(Math.min(...times)).toISOString(),
    // 같은 사안의 제목 변천 (시각순, 매체당 하나)
    timeline: [...new Map([...plain].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)).map((m) => [m.source, m])).values()]
      .slice(0, 30).map((m) => ({ s: m.source, t: m.publishedAt, h: m.title })),
  });
  // 매체 유형별 보도 분포와, 규칙으로 정한 단계·범위 (해석 없이 기준만 공개)
  const mix = {};
  for (const name of [rep.source, ...others]) { const t = outletType(name); mix[t] = (mix[t] || 0) + 1; }
  const n = 1 + others.length;
  const now = Date.now();
  const span = Date.parse(story.lastAt) - Date.parse(story.firstAt);
  story.mix = mix;
  story.stage = n >= 4 && recent3h >= Math.max(3, n * 0.5) ? '급증' : n >= 3 && span > 20 * 3600000 ? '지속' : now - Date.parse(story.lastAt) > 6 * 3600000 ? '감소' : '진행';
  const kinds = Object.keys(mix).filter((t) => t !== '기타');
  story.scope = (mix.지역지 || 0) > n / 2 ? '지역'
    : (kinds.length >= 3 && (mix.종합지 || mix.방송 || mix.통신)) || n >= 10 ? '전국' : '소수';
}
const clip = (s) => (s.length > 120 ? `${s.slice(0, 118).trim()}…` : s);

// 같은 사안의 Bing 기사에서 사진과 요약 한 줄을 가져온다
function attachPhoto(story, pool) {
  let best = null, score = 0;
  for (const b of pool) {
    const sims = story._gs.map((x) => dice(x, b.g));
    const s = Math.max(sims.reduce((a, v) => a + v, 0) / sims.length, Math.max(...sims) * 0.9);
    if (s > score) { score = s; best = b; }
  }
  if (!best || score < 0.42) return;
  if (best.image && !story.image) story.image = best.image;
  if (best.summary && !story.summary) story.summary = clip(best.summary);
}

// 의사결정용 신호: 규칙으로만 뽑고 해석은 덧붙이지 않는다
function buildSignals(sections, markets) {
  const stories = sections.flatMap((s) => s.items.map((it) => ({ ...it, sectionName: s.name })));
  const out = [];
  const n = (it) => 1 + it.related.length;
  // 확산: 여러 언론이 다루고, 그 절반 이상이 최근 3시간 안에 나온 사안
  for (const it of stories.filter((x) => n(x) >= 4 && x.recent3h >= Math.max(3, n(x) * 0.5)).sort((a, b) => b.recent3h - a.recent3h).slice(0, 3)) {
    out.push({ kind: 'spread', label: '급증', title: it.title, link: it.link, section: it.sectionName, detail: `최근 3시간 ${it.recent3h}곳 보도 · 언론 ${n(it)}곳` });
  }
  // 지속: 하루 넘게 보도가 이어지는 사안
  for (const it of stories.filter((x) => n(x) >= 3 && Date.parse(x.lastAt) - Date.parse(x.firstAt) > 20 * 3600000).sort((a, b) => n(b) - n(a)).slice(0, 2)) {
    const h = Math.round((Date.parse(it.lastAt) - Date.parse(it.firstAt)) / 3600000);
    out.push({ kind: 'persist', label: '지속', title: it.title, link: it.link, section: it.sectionName, detail: `${h}시간째 보도 · 언론 ${n(it)}곳` });
  }
  // 시장: 하루 1% 이상 움직였거나 한 달 중 최고·최저
  for (const m of markets) {
    const hi = m.spark.length && m.price >= Math.max(...m.spark);
    const lo = m.spark.length && m.price <= Math.min(...m.spark);
    if (Math.abs(m.changePct) < 1 && !hi && !lo) continue;
    const parts = [`전일 대비 ${m.changePct > 0 ? '+' : ''}${m.changePct.toFixed(2)}%`];
    if (hi) parts.push('최근 한 달 최고');
    if (lo) parts.push('최근 한 달 최저');
    out.push({ kind: 'market', label: '시장', title: `${m.name} ${m.price.toLocaleString('ko-KR')}${m.unit}`, section: '시장 지표', detail: parts.join(' · '), dir: m.change > 0 ? 'up' : 'down' });
  }
  return out;
}

// 국내 지수·종목·환율은 네이버 금융의 실시간 값을 쓴다 (Yahoo는 국내 시세가 20분가량 늦다)
const NAVER = {
  kospi: 'index/KOSPI', kosdaq: 'index/KOSDAQ', samsung: 'stock/005930', hynix: 'stock/000660',
  usdkrw: 'fx/FX_USDKRW', jpykrw: 'fx/FX_JPYKRW', eurkrw: 'fx/FX_EURKRW',
};
const numOf = (s) => Number(String(s ?? '').replace(/,/g, ''));
async function naverQuote(id) {
  const path = NAVER[id];
  if (!path) return null;
  const [kind, code] = path.split('/');
  const url = kind === 'fx'
    ? `https://m.stock.naver.com/front-api/marketIndex/productDetail?category=exchange&reutersCode=${code}`
    : `https://m.stock.naver.com/api/${kind}/${code}/basic`;
  const j = await get(url, 'json', 2);
  const r = kind === 'fx' ? j.result : j;
  const price = numOf(r.closePrice);
  const pct = numOf(r.fluctuationsRatio);
  const diff = Math.abs(numOf(kind === 'fx' ? r.fluctuations : r.compareToPreviousClosePrice));
  if (!Number.isFinite(price) || !price) return null;
  return {
    price, change: pct < 0 ? -diff : diff, changePct: pct,
    asOf: new Date(r.localTradedAt).toISOString(), status: r.marketStatus === 'OPEN' ? '장중' : '장 마감', source: '네이버 금융',
  };
}

// 국내 7개 지표만 빠르게 다시 받는다 (화면이 1분마다 부르는 가벼운 갱신용)
export async function collectLiveQuotes() {
  const ids = Object.keys(NAVER);
  const res = await Promise.allSettled(ids.map((id) => naverQuote(id)));
  return Object.fromEntries(ids.map((id, i) => [id, res[i].status === 'fulfilled' ? res[i].value : null]).filter(([, v]) => v));
}

export async function collectMarkets() {
  const results = await Promise.allSettled(MARKETS.map(async (m) => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(m.symbol)}?range=1mo&interval=1d`;
    const [yr, nv] = await Promise.allSettled([get(url, 'json'), naverQuote(m.id)]);
    const live = nv.status === 'fulfilled' ? nv.value : null;
    if (yr.status === 'rejected') {
      if (!live) throw yr.reason;
      return { id: m.id, group: m.group, name: m.name, note: m.note || '', unit: m.unit || '', digits: m.digits, ...live, spark: [] };
    }
    const r = yr.value.chart.result[0];
    const scale = m.scale || 1;
    const raw = r.indicators.quote[0].close || [];
    const bars = (r.timestamp || []).map((t, i) => ({ t, c: raw[i] })).filter((b) => b.c != null);
    const closes = bars.map((b) => +(b.c * scale).toFixed(m.digits));
    const price = +(r.meta.regularMarketPrice * scale).toFixed(m.digits);
    // 전일 종가: 마지막 일봉이 오늘(현재가 기준일) 것이면 그 직전, 아니면 마지막 일봉 자체 (장 시작 전·휴장일 대비)
    const day = (sec) => new Date((sec + (r.meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10);
    const lastIsToday = bars.length && day(bars.at(-1).t) === day(r.meta.regularMarketTime);
    const prev = lastIsToday ? (closes.length >= 2 ? closes.at(-2) : null) : (closes.at(-1) ?? null);
    const change = prev ? price - prev : 0;
    const base = {
      id: m.id, group: m.group, name: m.name, note: m.note || '', unit: m.unit || '', digits: m.digits,
      price, change: +change.toFixed(m.digits), changePct: prev ? +((change / prev) * 100).toFixed(2) : 0,
      spark: closes.slice(-22), asOf: new Date(r.meta.regularMarketTime * 1000).toISOString(), source: 'Yahoo Finance',
    };
    if (!live) return base;
    // 실시간 값으로 덮고, 추이선의 마지막 점도 맞춘다 (같은 날이면 바꾸고, 새 날이면 잇는다)
    const spark = [...base.spark];
    const kst = new Date(Date.parse(live.asOf) + 9 * 3600000).toISOString().slice(0, 10);
    const sameDay = bars.length && day(bars.at(-1).t) === kst;
    if (sameDay && spark.length) spark[spark.length - 1] = live.price; else spark.push(live.price);
    return { ...base, ...live, spark: spark.slice(-22) };
  }));
  return {
    markets: results.filter((r) => r.status === 'fulfilled').map((r) => r.value),
    errors: MARKETS.filter((_, i) => results[i].status === 'rejected').map((m) => `market:${m.id}`),
  };
}

// 핵심 키워드: 낱말과 연이어 나오는 두 낱말(구)을 함께 센다.
// 순위는 보도량을 제곱근으로 완화한 점수, 화면에 보이는 수는 실제 기사 수
function extractKeywords(sections, top = 20) {
  const stat = new Map(); // term -> { score, articles, stories }
  const add = (term, weight, articles) => {
    const s = stat.get(term) || { score: 0, articles: 0, stories: 0 };
    s.score += weight; s.articles += articles; s.stories += 1; s.maxOutlets = Math.max(s.maxOutlets || 0, articles);
    stat.set(term, s);
  };
  for (const s of sections) for (const it of s.items) {
    const list = tokenList(it.title);
    const related = it.related?.length || 0;
    const weight = 1 + Math.sqrt(related);
    for (const w of new Set(list)) add(w, weight, 1 + related);
    const pairs = new Set(list.pairs);
    for (const p of pairs) add(p, weight, 1 + related);
  }
  // 두 낱말이 대부분 붙어 다니면 구로 올리고, 낱말 단독 점수에서는 그만큼 뺀다
  for (const [term, s] of stat) {
    if (!term.includes(' ')) continue;
    const [a, b] = term.split(' ');
    const sa = stat.get(a), sb = stat.get(b);
    if (s.stories >= 2 && s.score >= 0.6 * Math.min(sa.score, sb.score)) {
      sa.score -= s.score; sb.score -= s.score;
    } else {
      stat.delete(term);
    }
  }
  // 후보를 점수순으로 보되, 실제 제목 검색과 똑같은 방식으로 다시 세어 화면의 숫자와 검색 결과가 어긋나지 않게 한다.
  // 이미 고른 키워드와 같은 기사들을 가리키는 말(한 사안의 낱말 여러 개)은 하나만 남긴다.
  // 낱말 경계로 센다: '인사'가 '인사이트'에 걸리지 않도록 제목을 같은 규칙으로 쪼갠 낱말 목록과 비교
  const stories = sections.flatMap((s) => s.items);
  const toks = new Map(stories.map((it) => { const l = tokenList(it.title); return [it, new Set([...l, ...l.pairs])]; }));
  const match = (term) => stories.filter((it) => toks.get(it).has(term));
  const chosen = [];
  for (const [word, s] of [...stat].filter(([, v]) => v.score >= 3 && v.stories >= 2 && (v.stories >= 3 || v.maxOutlets >= 3)).sort((a, b) => b[1].score - a[1].score)) {
    const hits = match(word);
    if (hits.length < 2) continue;
    const set = new Set(hits);
    if (chosen.some((c) => [...set].filter((x) => c.set.has(x)).length >= 0.7 * Math.min(set.size, c.set.size))) continue;
    chosen.push({ word, set, hits, stories: hits.length, articles: hits.reduce((a, it) => a + 1 + (it.related?.length || 0), 0) });
    if (chosen.length >= top) break;
  }
  // 화면은 키워드를 누르면 이 기사 묶음을 그대로 보여 준다 (숫자와 결과가 항상 같다)
  return chosen.map(({ word, hits, stories: n, articles }) => ({ word, stories: n, count: articles, links: hits.map((it) => it.link) }))
    .sort((a, b) => b.count - a.count);
}

// 국정 이슈 온도와 지수: 모두 공개된 보도·시세에서 계산하며, 여론조사나 지지율이 아니다
function buildIndices(stats, sections, markets, signals) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const stories = sections.flatMap((s) => s.items);
  const outletsOf = (it) => 1 + (it.related?.length || 0);
  const totalOutlets = stories.reduce((a, it) => a + outletsOf(it), 0) || 1;
  const top = [...stories].sort((a, b) => outletsOf(b) - outletsOf(a))[0];
  // 확산 속도: 지난 24시간 기사 중 최근 3시간 비중. 고르게 나오면 12.5%
  const speed = stats?.h24 ? stats.h3 / stats.h24 : 0;
  // 이슈 집중도: 가장 큰 사안 하나가 차지하는 보도 비중
  const focus = top ? outletsOf(top) / totalOutlets : 0;
  // 시장 변동: 12개 지표의 하루 등락 폭 평균
  const vol = markets.length ? markets.reduce((a, m) => a + Math.abs(m.changePct), 0) / markets.length : 0;
  const up = markets.filter((m) => m.change > 0).length;
  const spread = signals.filter((s) => s.kind === 'spread').length;
  // 보도 집중 지수(0~100): 보도 쏠림만 나타내며 국정에 대한 평가가 아니다. 시장 변동은 따로 둔다
  const temp = Math.round(clamp(
    30 + clamp((speed / 0.25 - 1) * 15, -15, 25) + clamp(focus * 150, 0, 30) + clamp(spread * 5, 0, 15),
    0, 100));
  const level = temp >= 75 ? '매우 높음' : temp >= 55 ? '높음' : temp >= 35 ? '보통' : '낮음';
  return {
    temperature: { value: temp, level, name: '보도 집중 지수' },
    speed: { value: Math.round(speed * 1000) / 10, note: '최근 3시간 기사 비중' },
    focus: { value: Math.round(focus * 1000) / 10, note: '가장 큰 사안의 보도 비중', title: top?.title || '' },
    volume: { value: stats?.h24 || 0, outlets: stats?.outlets || 0, note: '지난 24시간 기사 수' },
    market: { up, down: markets.filter((m) => m.change < 0).length, total: markets.length, vol: Math.round(vol * 100) / 100, note: '12개 지표 중 상승 수, 평균 등락폭' },
  };
}

// 여러 언론이 함께 다룬 사안 순으로 오늘의 주요 사안 선정
function pickHeadlines(sections, n = 5) {
  return sections.flatMap((s) => s.items.map((it) => ({ ...it, sectionId: s.id, sectionName: s.name })))
    .filter((it) => it.related.length >= 2 && it.known) // 이름이 확인된 매체의 기사만 1면에
    .sort((a, b) => b.related.length - a.related.length || b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, n);
}

const strip = ({ _tk, _gs, _members, _section, _merged, portal, major, g, known, ...rest }) => rest;

// prev: 직전 결과. 일부 소스가 실패하면 그 부분은 직전 값으로 채운다
export async function buildDashboard(prev = null) {
  const [news, mk, fr, pol, bok, ecos0] = await Promise.all([
    collectNews(), collectMarkets(),
    collectForeign().catch(() => ({ items: [], errors: ['foreign:all'], outlets: [] })),
    collectPolicy().catch(() => ({ errors: ['policy:all'] })),
    collectBok().catch(() => ({ notes: [], errors: ['bok:all'] })),
    collectEcos().catch(() => ({ items: [], errors: ['ecos:all'] })),
  ]);
  // 지표를 못 받으면 직전 값을 쓰되 기준 시각을 남긴다
  const ecos = ecos0.items?.length ? ecos0 : prev?.ecos ? { ...prev.ecos, staleAt: prev.ecos.staleAt || prev.generatedAt } : ecos0;
  const total = news.sections.reduce((n, s) => n + s.items.length, 0);
  if (total === 0 && mk.markets.length === 0) throw new Error('모든 소스 수집 실패');

  // 수집에 실패한 분야는 직전 자료로 채우되, 그 사실과 기준 시각을 함께 남긴다
  const sections = news.sections.map((s) => {
    if (s.items.length || !prev) return s;
    const old = prev.sections.find((p) => p.id === s.id);
    return old ? { ...old, staleAt: old.staleAt || prev.generatedAt } : s;
  });
  // 화면에 실릴 기사마다 언론사 원문 사진을 가져온다 (주요 사안 후보를 먼저)
  const shown = sections.flatMap((s) => s.items).sort((a, b) => (b.related?.length || 0) - (a.related?.length || 0));
  const ogCount = await enrichPhotos(shown, { limit: 12, deadline: 14000 });
  const markets = mk.markets.length ? mk.markets : prev?.markets || [];
  const signals = buildSignals(sections, markets);

  // 세계가 본 한국 + 국내외 교차 대조
  const fitems = fr.items.map((x, id) => ({ ...x, id }));
  const fclusters = clusterForeign(fitems);
  fclusters.forEach((c, ci) => c.items.forEach((x) => { x.cluster = ci; }));
  const displayed = sections.flatMap((s) => s.items.map((it) => Object.assign(it, { sectionName: s.name })));
  // 대조는 화면에 실린 사안만이 아니라 이번에 묶은 국내 사안 전체로 한다
  const secName = Object.fromEntries(SECTIONS.map((s) => [s.id, s.name]));
  const allStories = (news.all || displayed).map((it) => Object.assign(it, { sectionName: it.sectionName || secName[it._section] || '' }));
  const official = allStories.filter((it) => it._section === 'policy' || it.source === '정책브리핑');
  const xr = crossReference(allStories, fclusters, official);
  const idOf = new Map(fitems.map((x) => [x.link, x.id]));
  for (const it of allStories) {
    const m = xr.links.get(it.link);
    if (m) it.foreign = [...new Set(m.flatMap((x) => fclusters[x.ci].items.map((f) => f.id)))];
  }
  const shownLinks = new Set(displayed.map((it) => it.link));
  const extraLinks = new Set(xr.both.flatMap((b) => [b.domestic.story, ...b.domestic.alt]).filter((l) => !shownLinks.has(l)));
  const world = {
    items: fitems,
    clusters: fclusters.map((c) => ({ ids: c.items.map((x) => x.id), independent: c.independent, outlets: c.outlets })),
    outlets: fr.outlets,
  };
  const compare = {
    both: xr.both.map((b) => ({ ...b, foreign: b.foreign.map((l) => idOf.get(l)) })),
    foreignOnly: xr.foreignOnly.map((b) => ({ ...b, foreign: b.foreign.map((l) => idOf.get(l)) })),
    // 화면 분야 목록에는 없지만 비교에 쓰인 국내 사안 (상세 보기용)
    stories: allStories.filter((it) => extraLinks.has(it.link)).map(strip),
    domesticOnly: [...displayed].filter((it) => !xr.usedStories.has(it.link) && !xr.links.has(it.link) && (it.related?.length || 0) >= 4)
      .sort((a, b) => b.related.length - a.related.length).slice(0, 8).map((it) => it.link),
  };
  const sourceStats = buildSourceStats(news.stats.audit, displayed, fitems, fclusters);

  return {
    generatedAt: new Date().toISOString(),
    world,
    compare,
    sourceStats,
    policy: { ...pol, people: extractPeople(allStories) },
    bok,
    ecos,
    markets,
    headlines: pickHeadlines(sections).map(strip),
    signals,
    indices: buildIndices(news.stats, sections, markets, signals),
    photos: { og: ogCount, total: shown.length },
    hours: news.stats.hours,
    keywords: extractKeywords(sections),
    sections: sections.map((s) => ({ ...s, items: s.items.map(strip) })),
    errors: [...news.errors, ...mk.errors, ...fr.errors, ...(pol.errors || []), ...(bok.errors || []), ...(ecos0.errors || [])],
  };
}

// 출처 분석: 이번 수집 회차의 실측값만 낸다 (이력 저장소가 없어 7일·30일 추이는 산출하지 않음)
function buildSourceStats(audit, displayed, fitems, fclusters) {
  if (!audit) return null;
  const share = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
  const coll = Object.entries(audit.collected).sort((a, b) => b[1] - a[1]);
  const total = audit.members;
  const repCount = {};
  for (const it of displayed) repCount[it.source] = (repCount[it.source] || 0) + 1;
  const anyCount = {};
  for (const it of displayed) for (const s of new Set([it.source, ...(it.related || [])])) anyCount[s] = (anyCount[s] || 0) + 1;
  const hhi = Math.round(coll.reduce((a, [, n]) => a + ((n / total) * 100) ** 2, 0));
  const fBy = {};
  for (const x of fitems) fBy[x.outlet] = (fBy[x.outlet] || 0) + 1;
  const countries = { 대한민국: total };
  for (const x of fitems) countries[x.country] = (countries[x.country] || 0) + 1;
  return {
    measuredAt: new Date().toISOString(),
    scope: '이번 수집 회차(최근 2~3일 검색 결과) 기준',
    collected: { total, portal: audit.portalCount, outlets: coll.length, top: coll.slice(0, 20).map(([name, n]) => ({ name, type: outletType(name), n, share: share(n, total) })) },
    shown: {
      stories: displayed.length,
      rep: Object.entries(repCount).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([name, n]) => ({ name, n, share: share(n, displayed.length) })),
    },
    yonhap: {
      collected: audit.collected['연합뉴스'] || 0, collectedShare: share(audit.collected['연합뉴스'] || 0, total),
      rep: repCount['연합뉴스'] || 0, repShare: share(repCount['연합뉴스'] || 0, displayed.length),
      any: anyCount['연합뉴스'] || 0, anyShare: share(anyCount['연합뉴스'] || 0, displayed.length),
      reuse: audit.reuseYonhap, reuseShare: share(audit.reuseYonhap, total),
    },
    reuse: { n: audit.reuse, share: share(audit.reuse, total) },
    independent: { n: audit.independentTotal, share: share(audit.independentTotal, total), stories: audit.stories },
    concentration: { cr5: share(coll.slice(0, 5).reduce((a, [, n]) => a + n, 0), total), hhi },
    countries: Object.entries(countries).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })),
    foreign: {
      total: fitems.length, clusters: fclusters.length, independent: fclusters.reduce((a, c) => a + c.independent, 0),
      byOutlet: Object.entries(fBy).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })),
    },
    history: null,
  };
}
