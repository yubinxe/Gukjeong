// 스타트업 — 창업 생태계 보도·투자·공고를 공개 피드에서 모아 '사건' 단위로 묶고, 투자 통계를 낸다 (의존성 0, 테스트: test/startup.test.mjs)
// 원칙
//   · 피드·게시판에 실제로 있는 글만. 회사명·금액·단계는 제목에서 읽히는 것만 쓰고 추정하지 않는다.
//   · 같은 사건을 여러 매체가 쓰면 한 건으로 센다(출처 분석과 같은 원칙: 재인용은 원천 하나).
//   · 금액 통계는 '공개된 원화 금액'만. 평균 대신 중앙값(투자금은 소수의 큰 건이 평균을 끌어올리는 분포).
import { extract, parseDate, text as htmlText, decode, fetchKo } from "../_opportunities/lib.mjs";

const GN = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=KR&ceid=KR:ko`;
export const SOURCES = [
  // 전문 매체(RSS) — 창업 생태계를 매일 다루는 국내 매체
  { id: "platum", group: "전문 매체", name: "플래텀", url: "https://platum.kr/feed", type: "rss", pages: 3 },
  { id: "venturesquare", group: "전문 매체", name: "벤처스퀘어", url: "https://www.venturesquare.net/feed", type: "rss", pages: 6 }, // 하루 수십 건 — 30건짜리 피드 1쪽은 약 8시간(실측)
  { id: "startupn", group: "전문 매체", name: "스타트업엔", url: "https://www.startupn.kr/rss/allArticle.xml", type: "rss" },
  { id: "startuptoday", group: "전문 매체", name: "스타트업투데이", url: "https://www.startuptoday.kr/rss/allArticle.xml", type: "rss" },
  // 일반 언론 검색(구글 뉴스 RSS) — 전문 매체가 놓친 투자·상장·인수 보도를 그물처럼 잡는다
  { id: "gn-invest", group: "언론 검색", name: "검색 · 투자 유치", url: GN("스타트업 투자 유치 when:7d"), type: "rss", search: true },
  { id: "gn-series", group: "언론 검색", name: "검색 · 시리즈 라운드", url: GN("(시리즈A OR 시리즈B OR 시리즈C OR 프리A OR 시드투자) when:7d"), type: "rss", search: true },
  { id: "gn-exit", group: "언론 검색", name: "검색 · 상장·인수", url: GN("(스타트업 인수 OR 코스닥 상장 예비심사 OR 기술특례상장) when:7d"), type: "rss", search: true },
  { id: "gn-fund", group: "언론 검색", name: "검색 · 벤처펀드", url: GN("(벤처펀드 결성 OR 모태펀드 출자 OR 벤처캐피탈) when:7d"), type: "rss", search: true },
  // 공식 기관(게시판) — 정책·지원사업 공고
  { id: "mss-press", group: "공식 기관", name: "중소벤처기업부 보도자료", url: "https://www.mss.go.kr/site/smba/ex/bbs/List.do?cbIdx=86", type: "board" },
  { id: "kstartup", group: "공식 기관", name: "K-Startup 사업공고", url: "https://www.k-startup.go.kr/web/contents/bizpbanc-ongoing.do", type: "board", program: true },
];

// ── 피드 해석(RSS 2.0 · Atom 공용) ──
const unCdata = (s) => String(s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
const tag = (block, name) => { const m = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i")); return m ? unCdata(m[1]).trim() : ""; };
export function parseFeed(xml) {
  const x = String(xml), out = [];
  const blocks = [...x.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((m) => m[0]);
  const atom = blocks.length ? [] : [...x.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)].map((m) => m[0]);
  for (const b of [...blocks, ...atom]) {
    const title = htmlText(tag(b, "title"));
    let link = tag(b, "link");
    if (!link) link = b.match(/<link\b[^>]*href="([^"]+)"/i)?.[1] || "";
    const when = tag(b, "pubDate") || tag(b, "dc:date") || tag(b, "published") || tag(b, "updated");
    const t = Date.parse(when);
    const source = htmlText(tag(b, "source"));
    const summary = htmlText(tag(b, "description") || tag(b, "summary")).slice(0, 240);
    if (!title || !link) continue;
    out.push({ title, link: htmlText(link), at: Number.isFinite(t) ? new Date(t).toISOString() : null, source: source || null, summary });
  }
  return out;
}

// 구글 뉴스 제목은 '제목 - 매체명' — 매체명을 떼어 출처로 쓴다
export function splitOutlet(title, source) {
  const m = String(title).match(/^(.*\S)\s+[-–]\s+([^-–]{2,30})$/);
  if (m && (!source || m[2].trim() === source)) return { title: m[1].trim(), outlet: m[2].trim() };
  return { title: String(title).trim(), outlet: source || null };
}

// ── 분류: 제목 기준, 위에서부터 먼저 걸리는 것 ──
export const KINDS = [
  { id: "ipo", label: "상장", re: /(상장\s*(예비)?심사|예심\s*청구|상장\s*예심|코스닥\s*(상장|입성)|기술특례|공모가|수요예측|(?<!프리\s?)IPO|상장\s*(추진|완료|첫날|청구)|유가증권시장\s*상장)/i },
  { id: "mna", label: "인수·합병", re: /(인수|합병|M&A|피인수|엑시트|exit|지분\s*매각|경영권\s*매각)/i },
  { id: "deal", label: "투자 유치", re: /(투자\s*(를\s*)?유치|투자\s*받|시드\s*투자|프리\s*시리즈|시리즈\s*[A-F]|프리\s*[A-F]\b|프리A|브릿지\s*투자|후속\s*투자|라운드\s*(마무리|클로징|완료)|억\s*원?\s*(규모\s*)?투자|만\s*달러\s*(규모\s*)?투자)/i },
  { id: "crisis", label: "구조조정", re: /(폐업|파산|회생\s*절차|구조조정|권고사직|희망퇴직|정리해고|감원|서비스\s*종료|청산)/ },
  { id: "fund", label: "펀드·자본", re: /(펀드\s*(를\s*)?결성|조합\s*결성|모태펀드|출자\s*사업|벤처캐피(탈|털)|액셀러레이터|LP(?![A-Z])|운용사\s*선정|벤처투자\s*(시장|규모|실적))/ },
  { id: "policy", label: "정책·지원", re: /(중기부|중소벤처기업부|창업진흥원|창업\s*지원|지원\s*사업|공고|모집|팁스|TIPS|예비창업|초기창업|창업도약|규제\s*(샌드박스|특례)|벤처\s*인증|정책\s*자금|R&D)/i },
  { id: "global", label: "해외", re: /(해외\s*진출|글로벌\s*진출|미국\s*법인|실리콘밸리|일본\s*진출|CES|해외\s*투자자|현지\s*법인)/ },
];
export const KIND_LABEL = Object.fromEntries([...KINDS.map((k) => [k.id, k.label]), ["scene", "생태계"]]);
// '투자 유치 지원·투자유치의 장·유치율'처럼 투자 행사·제도를 다룬 글은 투자 사건이 아니다
const DEAL_NOISE = /(지원|의\s*장|도전|개최|포럼|설명회|데모데이|아카데미|유치율|전략은|논의|검토|교육|업무\s*협약|MOU|커넥트|한자리|기회|경험|홍보|성료|테크쇼|과정의|성과)/;
// 여러 회사·여러 해를 합친 실적('1106개사 12.5조', '넥스트라운드 10년…', '누적')은 한 라운드가 아니라 자본 시장 흐름
export const AGGREGATE = /(\d+\s*년\s*(간|동안|새)|\d+\s*년\s*…|출범\s*\d+\s*년|\d[\d,]*\s*(개사|개\s*기업|개\s*팀)|(기업|스타트업|팀)\s*\d+\s*곳|합계|총액)/;
// 여러 회사를 한데 엮은 소식 모음('[스타트업 안테나] A 80억·B 인수…')은 각 사건이 따로 보도되므로 다시 세지 않는다
export const DIGEST = /^\s*[\[【]\s*([^\]】]*(안테나|서머리|브리핑|모음|위클리|주간|라운드\s*업|투자\s*(소식|동향)|한눈에|종합)[^\]】]*)[\]】]/i;
// 정부 예산('예산 29조…7대 시드 투자 강화')의 '시드·투자'는 창업 라운드가 아니다
// 해외 기업의 라운드('美 방산 스타트업 커버넌트 7500억')는 국내 투자 통계에 섞지 않고 '해외'로
const FOREIGN = /((美|中|日|英|佛|獨)\s*\S{0,6}\s*스타트업|(미국|중국|일본|영국|프랑스|독일|이스라엘|유럽|실리콘밸리)\s*(의\s*)?(\S{1,6}\s*)?스타트업)/;
const BUDGET = /(예산|\d{4}\s*예산|정부\s*출연)/;
export function kindOf(title) {
  if (DIGEST.test(title)) return "scene";
  for (const k of KINDS) {
    if (!k.re.test(title)) continue;
    if (k.id === "deal" && DEAL_NOISE.test(title)) continue;
    if (k.id === "deal" && AGGREGATE.test(title)) return "fund";
    if (k.id === "deal" && BUDGET.test(title)) return "policy";
    if (k.id === "deal" && FOREIGN.test(title)) return "global";
    return k.id;
  }
  return "scene";
}

// ── 투자 단계 ──
const STAGE_RE = /(프리\s*IPO|프리\s*시리즈\s*[A-F]|프리\s*[A-F](?![a-z])|시리즈\s*[A-F]\+?|시드|엔젤|브릿지)/i;
export const STAGE_ORDER = ["엔젤·시드", "프리A", "시리즈A", "시리즈B", "시리즈C", "시리즈D 이후", "브릿지", "프리IPO"];
// 제목에 단계가 여럿이면(‘시드 98일 만에 시리즈A’) 가장 뒤 단계 — 앞 단계는 대개 지난 라운드 언급
export function stageOf(title) {
  const all = [...String(title).matchAll(new RegExp(STAGE_RE.source, "gi"))].map((m) => stageName(m[1])).filter(Boolean);
  return all.length ? all.sort((a, b) => STAGE_ORDER.indexOf(b) - STAGE_ORDER.indexOf(a))[0] : null;
}
function stageName(raw) {
  const s = raw.replace(/\s+/g, "").toUpperCase();
  if (s === "시드" || s === "엔젤") return "엔젤·시드";
  if (s === "프리IPO") return "프리IPO";
  if (s === "브릿지") return "브릿지";
  const L = s.match(/([A-F])\+?$/)?.[1];
  if (s.startsWith("프리")) return L === "A" ? "프리A" : `시리즈${L}`; // 프리B 는 B 묶음으로(표본이 작아 단계를 쪼개지 않는다)
  if (L === "A" || L === "B" || L === "C") return `시리즈${L}`;
  return "시리즈D 이후";
}

// ── 금액: 원화 '억 원' 단위로. 달러 금액은 환산하지 않고 따로 둔다(환율 가정을 넣지 않기 위해) ──
// 기업가치·매출·누적 투자처럼 '이번 라운드 금액'이 아닌 숫자는 건너뛴다
const num = (s) => Number(String(s).replace(/,/g, ""));
const NOT_ROUND = /(ARR|MAU|기업\s*가치|가치|밸류에이션|평가액|매출|누적|시가\s*총액|시총|영업\s*이익|순이익|손실|적자|거래액|예산|\d+\s*년\s*간|\d+\s*년\s*동안)\s*(투자\s*(금|액)?|금액|규모)?\s*(은|는|이|가|을|를)?\s*(약|총)?\s*$/;
const NOT_ROUND_AFTER = /^\s*(원\s*)?((의\s*)?(기업\s*가치|가치|밸류|평가)|(을|를)?\s*(돌파|달성|넘))/;
const OTHER_CUR = /^\s*(위안|엔(?!젤)|유로|파운드|루피|홍콩\s*달러|싱가포르\s*달러)/;
// 달러(복합: 1억 4천만 · 2억 9,000만) → 원화(조·천억·억) 순으로 찾는다
const MONEY = /(\d+(?:\.\d+)?)\s*억\s*(?:(\d+)\s*천\s*만|(\d[\d,]*)\s*만)?\s*달러|(\d[\d,]*(?:\.\d+)?)\s*(천\s*만|만)\s*달러|(\d+(?:\.\d+)?)\s*조(?:\s*(\d+)\s*천\s*억|\s*(\d[\d,]*)\s*억)?|(\d+(?:\.\d+)?)\s*천\s*억|(\d[\d,]*(?:\.\d+)?)\s*억/g;
export function amountOf(title) {
  const t = String(title).replace(/\s+/g, " ");
  if (AGGREGATE.test(t)) return null;
  for (const m of t.matchAll(MONEY)) {
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 10);
    if (NOT_ROUND.test(t.slice(Math.max(0, m.index - 14), m.index)) || NOT_ROUND_AFTER.test(after) || OTHER_CUR.test(after)) continue;
    if (m[1]) return { usd: num(m[1]) * 1e8 + (m[2] ? num(m[2]) * 1e7 : m[3] ? num(m[3]) * 1e4 : 0), cur: "USD", raw: m[0].trim() };
    if (m[4]) return { usd: num(m[4]) * (/천/.test(m[5]) ? 1e7 : 1e4), cur: "USD", raw: m[0].trim() };
    if (m[6]) return { krw100m: num(m[6]) * 10000 + (m[7] ? num(m[7]) * 1000 : m[8] ? num(m[8]) : 0), cur: "KRW", raw: m[0].trim() };
    if (m[9]) return { krw100m: num(m[9]) * 1000, cur: "KRW", raw: m[0].trim() };
    if (m[10] && num(m[10]) > 0) return { krw100m: num(m[10]), cur: "KRW", raw: `${m[10]}억` };
  }
  return null;
}
const moneyKey = (a) => (a ? `${a.cur}:${a.cur === "USD" ? a.usd : a.krw100m}` : null);

// ── 사건 묶기: 문자 2-그램 유사도(자카드). 같은 금액·같은 단계면 문턱을 낮춘다 ──
const norm = (s) => String(s).replace(/\[[^\]]*\]|【[^】]*】|\([^)]*\)/g, " ").replace(/[“”"'‘’…·,.!?:;~\-–—|/]/g, " ").replace(/\s+/g, " ").trim();
export function grams(s) {
  const g = new Set(), t = norm(s).replace(/\s/g, "");
  for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2));
  return g;
}
export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
}
// 제목 첫머리의 주어('물류 로봇 스타트업 가온랩스, …' → 가온랩스). 쉼표·말줄임 앞 마지막 낱말, 2–12자일 때만
export function subjectOf(title) {
  const head = String(title).replace(/^\s*(\[[^\]]*\]|【[^】]*】)\s*/, "").split(/[,，…∙·:]|\s[-–—]\s/)[0].trim();
  if (!head || head.length > 30) return null;
  const w = head.replace(/[‘’“”'"]/g, "").split(/\s+/).pop();
  return w && w.length >= 2 && w.length <= 12 && !/^(스타트업|기업|업계|정부|국내|해외|투자|유치)$/.test(w) && !/(에|에서|을|를|은|는|의|도|와|과|다)$/.test(w) ? w : null; // 조사로 끝나면 주어가 아니라 서술
}
export function cluster(items, { threshold = 0.42, windowH = 72 } = {}) {
  const sorted = [...items].sort((a, b) => (a.at || "").localeCompare(b.at || "")).map((x) => ({ ...x, subject: subjectOf(x.title) }));
  const out = [];
  for (const it of sorted) {
    const g = grams(it.title);
    let best = null, bestS = 0;
    for (const c of out) {
      if (it.at && c.lastAt && Math.abs(Date.parse(it.at) - Date.parse(c.lastAt)) > windowH * 3600e3) continue;
      let s = jaccard(g, c.g);
      const sameMoney = it.amount && c.amount && moneyKey(it.amount) === moneyKey(c.amount);
      // 500억 원(5천만 달러) 이상이 72시간 안에 똑같이 두 번 나오는 일은 드물다 — 표기(1.6조·1조6000억)가 달라도 같은 사건
      const big = sameMoney && (it.amount.cur === "KRW" ? it.amount.krw100m >= 500 : it.amount.usd >= 5e7);
      const sameSubject = it.subject && it.subject === c.subject;
      if (big || (sameMoney && sameSubject)) s += 0.3;
      else if (sameSubject && it.kind === c.kind && it.kind !== "scene") s += 0.15;
      else if (sameMoney && it.stage && it.stage === c.stage) s += 0.2;
      else if (sameMoney) s += 0.12;
      if (s > bestS) { bestS = s; best = c; }
    }
    if (best && bestS >= threshold) {
      best.articles.push(it);
      if (it.outlet && !best.outlets.includes(it.outlet)) best.outlets.push(it.outlet);
      if (it.at && (!best.lastAt || it.at > best.lastAt)) best.lastAt = it.at;
      best.amount ||= it.amount; best.stage ||= it.stage;
      if (best.kind === "scene" && it.kind !== "scene") best.kind = it.kind;
      for (const x of g) best.g.add(x);
      continue;
    }
    out.push({ ...it, g: new Set(g), articles: [it], outlets: it.outlet ? [it.outlet] : [], firstAt: it.at, lastAt: it.at });
  }
  return out.map(({ g, articles, subject, ...c }) => ({
    ...c,
    count: articles.length,
    related: articles.slice(1).map((a) => ({ title: a.title, link: a.link, outlet: a.outlet, at: a.at })).slice(0, 6),
  }));
}

// ── 통계: 중앙값·사분위·공개율. 표본이 작으면 비교를 보류한다 ──
export function quantile(sorted, p) {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}
export const SMALL_N = 5;
// coverFrom: 수집이 실제로 닿는 가장 이른 시각(원천마다 피드 길이가 달라 오래된 기간은 덜 잡힌다).
//   complete — 이 기간 전체가 수집 범위 안 · comparable — 직전 같은 길이 기간까지 범위 안(그래야 증감 비교가 공정)
export function stats(events, { days, now = Date.now(), coverFrom = null } = {}) {
  const cut = now - days * 86400e3, prevCut = now - 2 * days * 86400e3;
  const complete = coverFrom == null || cut >= coverFrom, comparable = coverFrom == null || prevCut >= coverFrom;
  const inWin = (e, a, b) => e.firstAt && Date.parse(e.firstAt) > a && Date.parse(e.firstAt) <= b;
  const cur = events.filter((e) => inWin(e, cut, now + 3600e3)), prev = events.filter((e) => inWin(e, prevCut, cut));
  const deals = cur.filter((e) => e.kind === "deal");
  const krw = deals.map((e) => e.amount?.cur === "KRW" ? e.amount.krw100m : null).filter((v) => v != null).sort((a, b) => a - b);
  const byKind = {};
  for (const e of cur) byKind[e.kind] = (byKind[e.kind] || 0) + 1;
  const prevByKind = {};
  for (const e of prev) prevByKind[e.kind] = (prevByKind[e.kind] || 0) + 1;
  const stages = Object.fromEntries(STAGE_ORDER.map((s) => [s, 0]));
  for (const e of deals) if (e.stage) stages[e.stage]++;
  const mean = krw.length ? krw.reduce((a, b) => a + b, 0) / krw.length : null;
  const median = quantile(krw, 0.5);
  return {
    days, complete, comparable, events: cur.length, articles: cur.reduce((a, e) => a + e.count, 0),
    byKind, prevByKind, prevEvents: prev.length,
    deals: {
      n: deals.length, prevN: prev.filter((e) => e.kind === "deal").length,
      disclosed: krw.length, disclosedRate: deals.length ? krw.length / deals.length : null,
      median, p25: quantile(krw, 0.25), p75: quantile(krw, 0.75), max: krw.at(-1) ?? null, mean,
      // 평균이 중앙값보다 얼마나 큰가 — 1을 크게 넘으면 큰 한두 건이 평균을 끌어올린 것
      skew: mean && median ? mean / median : null,
      sum: krw.length ? krw.reduce((a, b) => a + b, 0) : null,
      usd: deals.filter((e) => e.amount?.cur === "USD").length,
      small: krw.length < SMALL_N,
    },
    stages,
  };
}

// ── 한 원천 읽기 ──
const PROGRAM_WANT = /(모집|공고|지원|선정|공모|참가|접수|신청|창업|벤처|스타트업|팁스|TIPS)/i;
export async function scanSource(src, { fetchImpl = fetch, timeout = 6000, now = Date.now(), retryWait = 1500 } = {}) {
  const t0 = Date.now();
  try {
    let res = await fetchKo(src.url, { fetchImpl, timeout });
    // 구글 뉴스 검색은 연달아 부르면 429 를 준다 — 한 번만, 잠깐 쉬고 다시
    if ((res.status === 429 || res.status === 503) && Date.now() - t0 < timeout - 3000) {
      await new Promise((r) => setTimeout(r, retryWait));
      res = await fetchKo(src.url, { fetchImpl, timeout: Math.max(1500, timeout - (Date.now() - t0)) });
    }
    if (!res.ok) return { ...src, ok: false, status: res.status, ms: Date.now() - t0, items: [] };
    const body = await decode(res);
    let raw;
    if (src.type === "rss") {
      let list = parseFeed(body);
      // 워드프레스 피드는 ?paged=N 으로 이전 글을 더 준다 — 수집 범위(관측 기간)를 넓힌다. 한 쪽이라도 실패하면 거기서 멈춤
      for (let pg = 2; pg <= (src.pages || 1) && Date.now() - t0 < timeout; pg++) {
        try {
          const r = await fetchKo(`${src.url}${src.url.includes("?") ? "&" : "?"}paged=${pg}`, { fetchImpl, timeout: Math.max(1500, timeout - (Date.now() - t0)) });
          if (!r.ok) break;
          const more = parseFeed(await decode(r));
          if (!more.length) break;
          list = list.concat(more);
        } catch { break; }
      }
      raw = list.map((x) => { const s = splitOutlet(x.title, x.source); return { ...x, title: s.title, outlet: s.outlet || src.name }; });
    } else {
      const base = res.finalUrl || res.url || src.url;
      raw = extract(body, base).filter((x) => PROGRAM_WANT.test(x.title))
        .map((x) => ({ title: x.title, link: x.url || src.url, at: x.date ? `${x.date}T00:00:00+09:00` : null, outlet: src.name, summary: "" }));
      raw = raw.map((x) => ({ ...x, at: x.at ? new Date(Date.parse(x.at)).toISOString() : null }));
    }
    const items = raw.map((x) => {
      const kind = src.program ? "policy" : kindOf(x.title);
      return { title: x.title, link: x.link, at: x.at, outlet: x.outlet, summary: x.summary || "", source: src.id, group: src.group, kind, stage: kind === "deal" ? stageOf(x.title) : null, amount: kind === "deal" || kind === "fund" || kind === "mna" ? amountOf(x.title) : null };
    }).filter((x) => !x.at || Date.parse(x.at) <= now + 3600e3);
    // 수집 범위: 피드가 꽉 찼으면(최근 글만 잘려 옴) 가장 오래된 글 시각까지, 검색은 최대 7일(when:7d)
    const times = items.map((x) => Date.parse(x.at)).filter(Number.isFinite);
    const oldest = times.length ? Math.min(...times) : null;
    const horizon = src.type !== "rss" ? null : src.search ? Math.max(now - 7 * 86400e3, raw.length >= 95 && oldest ? oldest : 0) : raw.length >= 20 && oldest ? oldest : null;
    return { ...src, ok: true, status: res.status, ms: Date.now() - t0, horizon, items };
  } catch (e) {
    return { ...src, ok: false, status: 0, error: e.name === "TimeoutError" ? "시간 초과" : "연결 실패", ms: Date.now() - t0, items: [] };
  }
}

export { parseDate };
