// 강남·서초 생활권 기회 — 전용 파서와 '읽어 내기'(지역·유형·대상·기간) (의존성 0, 테스트는 test/life.test.mjs)
// 원칙: 원문에 적힌 것만 읽는다. 연도가 빠진 날짜는 '가장 가까운 앞날'로 보되, 못 읽으면 null 로 둔다.

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#039": "'", nbsp: " ", middot: "·" };
const ent = (t) => String(t).replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));
const strip = (h) => ent(String(h).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const pad = (n) => String(n).padStart(2, "0");
const ymd = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null);
export const kstToday = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

/* ── 날짜 범위: '2026. 12. 8.(화) ~ 12. 14.(월)' · '12월 2일(수)~30일(수)' · '2026.12.09 - 2026.12.11' ── */
// 연도 없는 날짜는 기준일(ref)에서 가장 가까운 해로(기준보다 넉 달 넘게 앞이면 이듬해)
function guessYear(m, d, ref) {
  const [ry, rm] = ref.split("-").map(Number);
  return m < rm - 4 ? ry + 1 : m > rm + 7 ? ry - 1 : ry;
}
const TOKEN = /(?:(20\d{2})\s*(?:년|[.\-/])\s*)?(\d{1,2})\s*(?:월|[.\-/])\s*(\d{1,2})\s*(?:일|\.)?(?![\d:])|~\s*(\d{1,2})\s*일/g;
export function parseDates(s, ref = kstToday()) {
  const out = []; let lastY = null, lastM = null;
  for (const m of String(s).matchAll(TOKEN)) {
    if (m[4]) { if (lastM) { const v = ymd(lastY, lastM, +m[4]); if (v) out.push(v); } continue; } // '~30일' 처럼 날만 적은 끝
    const mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    const y = m[1] ? +m[1] : lastY ?? guessYear(mo, d, ref);
    const v = ymd(y, mo, d); if (!v) continue;
    out.push(v); lastY = y; lastM = mo;
  }
  return out;
}
export function parseRange(s, ref) {
  const ds = parseDates(s, ref);
  if (!ds.length) return null;
  const end = ds.length > 1 && ds[1] >= ds[0] ? ds[1] : null;
  return { start: ds[0], end };
}

/* ── 항목 표가 없는 공고문: '원서접수 : 2026. 12. 15.(화) ~ 12. 17.(목)', '신청기간 2027. 1. 11.(월) ~ 1. 15.(금)까지',
   '공고기간 : … ~ 12. 18.(금) 18시까지' 처럼 본문에 적힌 신청 창을 우선순위대로 찾는다. 근무·계약·임용 기간은 읽지 않는다 ── */
const WINDOW = ["원서\\s*접수", "접수\\s*기간", "신청\\s*기간", "모집\\s*기간", "공모\\s*기간", "사업\\s*접수", "접수\\s*일정", "신청\\s*일정", "신청\\s*기한", "접수\\s*기한", "제출\\s*기한", "신청\\s*마감", "접수\\s*마감", "공고\\s*기간"];
export function applyWindow(t, ref) {
  const s = String(t);
  for (const k of WINDOW) {
    const m = s.match(new RegExp(`${k}\\s*[:：]?\\s*([^가-힣]{0,6}(?:20\\d{2}|\\d{1,2})[\\s\\S]{0,70})`));
    if (!m) continue;
    const val = m[1].split(/\s[●○■□▶▷◆◇❍※]|\s\d\.\s[가-힣]|\s[가-하]\.\s|\s-\s[가-힣]/)[0];
    const r = parseRange(val, ref);
    if (!r) continue;
    // 날짜 하나뿐인데 '~' 뒤이거나 '까지'가 붙으면 그 날이 마감
    if (!r.end && (/~\s*$/.test(val.slice(0, val.search(/\d/))) || /까지|마감|限/.test(val.slice(0, 40)))) return { start: r.start, end: r.start };
    return r;
  }
  return null;
}

/* ── '● 모집기간 : … ● 진행장소 : …' 같은 상세 본문의 항목 ── */
const LABEL = /(?:^|[●○■□▶▷◆◇※❍◎\-·*ㅇ]|\s)\s*(모집\s*대상|신청\s*대상|참여\s*대상|신청\s*자격|지원\s*자격|참가\s*자격|대\s*상|모집\s*기간|신청\s*기간|접수\s*기간|신청\s*기한|접수\s*기한|진행\s*기간|진행\s*일시|행사\s*기간|교육\s*기간|운영\s*기간|일\s*시|진행\s*장소|교육\s*장소|장\s*소|참\s*가\s*비|수\s*강\s*료|참\s*여\s*비|비\s*용|사\s*업\s*명|활동\s*내용|지원\s*내용|사업\s*내용|교육\s*내용|주요\s*내용|행사\s*내용|프로그램|내\s*용|모집\s*인원|선발\s*인원|모집\s*규모|신청\s*방법|접수\s*방법|지원\s*혜택|활동\s*혜택|혜\s*택|활동\s*기간|결과\s*발표)\s*[:：]\s*/g;
// 요약: 공고문에 적힌 항목만 골라 '무엇·인원·혜택·신청' 순으로 짧게. 지어내지 않는다(없으면 비움)
const POINT = [["무엇", ["활동내용", "지원내용", "사업내용", "교육내용", "주요내용", "행사내용", "프로그램", "내용"]], ["인원", ["모집인원", "선발인원", "모집규모"]], ["혜택", ["지원혜택", "활동혜택", "혜택"]], ["활동", ["활동기간"]], ["신청", ["신청방법", "접수방법"]], ["발표", ["결과발표"]]];
const tidy = (v, n) => v.replace(/\(?\s*https?:\/\/\S+\s*\)?/g, "").replace(/\s+(를|을|로|으로|에서)(?=\s)/g, "$1").replace(/\s*\(\s*\)\s*/g, " ").replace(/\s{2,}/g, " ").replace(/[\s,·:]+$/, "").trim().slice(0, n);
// 첫 안내 문장: '…모집합니다.' '…운영합니다.'처럼 공고의 요지를 말하는 문장
const LEDE = /([가-힣A-Za-z0-9「」『』()·,\-\s'"‘’“”<>]{14,150}?(?:모집|운영|개최|진행|지원|추진|실시|안내)(?:합니다|하오니|하고자 합니다|드립니다))/;
export function parseFields(t, ref) {
  const s = String(t), hits = [...s.matchAll(LABEL)], f = {};
  hits.forEach((m, i) => {
    const key = m[1].replace(/\s+/g, "");
    const val = s.slice(m.index + m[0].length, hits[i + 1]?.index ?? m.index + m[0].length + 160).split(/\s[●○■□▶▷◆◇※❍◎ㅇ]\s|※|\s\d{1,2}\.\s(?=[가-힣])/)[0].trim().slice(0, 140);
    if (val && !(key in f)) f[key] = val;
  });
  const pick = (...ks) => ks.map((k) => f[k]).find(Boolean) || null;
  const apply = pick("모집기간", "신청기간", "접수기간", "신청기한", "접수기한");
  const win = apply ? parseRange(apply, ref) : applyWindow(s, ref);
  const held = pick("진행일시", "일시", "진행기간", "행사기간", "교육기간", "운영기간");
  const points = POINT.map(([label, ks]) => { const v = pick(...ks); return v && tidy(v, 90).length >= 2 ? [label, tidy(v, 90)] : null; }).filter(Boolean).slice(0, 4);
  // 공고의 요지가 아닌 부수 안내(개별 문자·확정 여부·문의·첨부)는 건너뛰고 다음 문장을 본다
  const lede = [...s.matchAll(new RegExp(LEDE, "g"))].slice(0, 6).map((m) => m[1]).find((v) => !/여부|개별|문자|문의|첨부|발송|유의|취소|Copyright|개인정보|로그인|바로가기/.test(v));
  return {
    period: win,
    when: held ? parseRange(held, ref) : null,
    place: pick("진행장소", "교육장소", "장소")?.replace(/\(.*$/, "").trim().slice(0, 40) || null,
    target: pick("모집대상", "신청대상", "참여대상", "신청자격", "지원자격", "참가자격", "대상")?.replace(/\s+-\s.*$/, "").slice(0, 60) || null,
    fee: pick("참가비", "수강료", "참여비", "비용")?.slice(0, 30) || null,
    gist: lede ? tidy(lede.replace(/^.*["']\s*>\s*/, "").replace(/^[\s\-·,"'>]+/, "").replace(/^(상세\s*(정보|내용)|본문|(모집\s*)?공고(\s*내용)?)\s+/, ""), 140) : null,
    points: points.length ? points : null,
  };
}

/* ── 상세 페이지의 대표 사진(og:image). 사이트 공용 로고·빈 그림은 버린다 ── */
export function posterOf(html, base) {
  const m = String(html).match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  if (!m || /og_image|logo|images\/inc\/image\.png|favicon|default|noimg/i.test(m[1])) return null;
  try { const u = new URL(ent(m[1]), base); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; }
}

/* ── 코엑스 행사 일정(전체 일정 목록) ── */
const COEX_DROP = /(웨딩|웨덱스|베이비|맘앤|육아|임신|출산|치과|메디|개원|홈테이블|리빙|반려|펫|EXAM|입학|입시|골프|캠핑|주얼리|뷰티|코스메|미용|헤어|네일|커피|카페쇼|주류|와인|낚시|웨딩)/i;
export function parseCoex(html, base) {
  const out = [], seen = new Set();
  for (const chunk of String(html).split(/class=['"]BlogPost-item['"]/).slice(1)) {
    const href = chunk.match(/href=['"]([^'"]+)['"]/)?.[1];
    const title = strip(chunk.match(/BlogEventItemCont-tit['"]>([\s\S]*?)<\/h4>/)?.[1] || "");
    if (!href || title.length < 3 || seen.has(title) || COEX_DROP.test(title)) continue;
    seen.add(title);
    const range = (chunk.match(/BlogEventItemCont-date['"]>([^<]+)</)?.[1] || "").match(/(20\d{2})\.(\d{2})\.(\d{2})\s*-\s*(20\d{2})\.(\d{2})\.(\d{2})/);
    let url; try { url = new URL(ent(href), base); url.search = ""; url = url.href; } catch { continue; }
    const img = chunk.match(/<img[^>]+src=['"]([^'"]+)['"]/)?.[1];
    out.push({
      title, url, cate: strip(chunk.match(/BlogEventItemCont-cate[^>]*>([\s\S]*?)<\/p>/)?.[1] || "") || null,
      place: `코엑스 ${strip(chunk.match(/BlogEventItemCont-hall['"]>([\s\S]*?)<\/div>/)?.[1] || "")}`.trim(),
      when: range ? { start: `${range[1]}-${range[2]}-${range[3]}`, end: `${range[4]}-${range[5]}-${range[6]}` } : null,
      image: img ? encodeURI(decodeURI(ent(img))) : null,
    });
  }
  return out;
}

/* ── 스타필드 코엑스몰: 첫 화면의 이벤트 중 별마당도서관 강연·공연만 ── */
export function starfieldEventIds(html) {
  return [...new Set([...String(html).matchAll(/\/coexmall\/eventBenefit\/events\/(EV\d{10,})/g)].map((m) => m[1]))];
}
const LIB = /(별마당|강연|특강|콘서트|공연|도서관|북토크|작가|인문|명사|저자)/;
export function parseStarfieldEvent(html, url, ref) {
  const og = (p) => ent(String(html).match(new RegExp(`property=["']og:${p}["'][^>]+content=["']([^"']*)["']`))?.[1] || "");
  const title = og("title").replace(/\s*\|\s*스타필드.*$/, "").trim();
  const desc = og("description");
  const alts = [...String(html).matchAll(/<img[^>]+alt=["']([^"']{20,})["']/g)].map((m) => ent(m[1])).filter((a) => LIB.test(a));
  const body = [desc, ...alts].join(" ");
  if (!title || !LIB.test(`${title} ${body}`)) return null;
  return { title, url, image: og("image") || null, summary: (alts[0] || desc).replace(/^[^-]+-\s*/, "").slice(0, 160), when: parseRange(body, ref), place: "스타필드 코엑스몰 별마당도서관" };
}

/* ── 서초청년센터 '청년 정책 알림': '[강남/교육] 기관 <사업명> 모집 안내' ── */
export function parseTagTitle(t) {
  const m = String(t).match(/^\[([^\]/]+)\/([^\]]+)\]\s*(.*)$/);
  if (!m) return { region: null, field: null, title: String(t) };
  const org = m[3].match(/^(.*?)\s*<(.+?)>\s*(.*)$/);
  return { region: m[1].trim(), field: m[2].trim(), org: org ? org[1].trim() : null, title: org ? `${org[2]}${org[3] && !/^(모집\s*)?안내$/.test(org[3]) ? ` ${org[3].replace(/\s*안내$/, "")}` : ""}` : m[3], raw: String(t) };
}

/* ── 읽어 내기: 지역 · 유형 · 대상 · 무료 ── */
const GN = /(강남|코엑스|COEX|삼성동|삼성역|역삼|선릉|논현|신사동|압구정|청담|대치|도곡|개포|일원|수서|세곡|자곡|테헤란|양재천|봉은사|별마당|스타필드|넥스트허브)/i;
const SC = /(서초|반포|방배|양재(?!천)|잠원|내곡|우면|교대|서래|고속터미널|예술의전당|국립중앙도서관|서리풀|신반포|사평)/;
const OTHER_GU = /(종로|중구|용산|성동|광진|동대문|중랑|성북|강북|도봉|노원|은평|서대문|마포|양천|강서|구로|금천|영등포|동작|관악|송파|강동)(?=구|[\s,)>·]|$)/;
export function zoneOf(text, fallback = null) {
  const t = String(text);
  const gn = GN.test(t), sc = SC.test(t);
  if (gn && sc) return "강남·서초";
  if (gn) return "강남";
  if (sc) return "서초";
  if (OTHER_GU.test(t)) return "타 자치구";
  return fallback;
}
// 유형: 위에서부터 먼저 맞는 것(가장 지렛대가 큰 것)
export const TYPES = [
  ["참여·위촉", /(위원|자문단|참여단|평가단|서포터즈|기자단|배심원|(?<!전)통장(?!터|심사)|주민자치|모니터링단|모니터단|홍보대사|운영진|대변인|특보|청년위|청년의회|청년정책네트워크|연설대전)/],
  ["커리어", /(채용|인턴|일자리|취업|커리어|구직|입주기업|창업|스타트업|자격|응시료|어학|직무|면접|이력서|포트폴리오|컴업|고용노동대학)/],
  ["지원·혜택", /(지원금|바우처|지원사업|월세|주거|장학|수당|대출|이자|무료\s*건강|의료비|교통비|안심주택)/],
  ["네트워킹", /(포럼|컨퍼런스|콘퍼런스|세미나|설명회|간담회|토론회|네트워킹|밋업|박람회|페스티벌|서밋|summit|소셜링|발대식|Convention|Exhibition)/i],
  ["특강·배움", /(특강|강연|강좌|아카데미|인문학|북토크|북클럽|독서|작가|명사|클래스|교육|과정|학교|대학|스쿨|힙독|트렌드)/],
  ["문화", /(공연|콘서트|전시|축제|체험|문화|음악회|만들기|크리스마스|버스킹|팝업)/],
];
export const typeOf = (t) => TYPES.find(([, re]) => re.test(t))?.[0] || "기회";
const YOUTH = /(청년|대학생|대학원생|2030|MZ|만\s*1[89]|만\s*39|사회초년생|취준)/;
const UNFIT = /(어르신|노인|시니어|중장년|신중년|50\+|5060|4050|아동|유아|초등|어린이|키즈|학부모|자녀|임산부|아이돌봄|돌봄교사|장애인|경력단절|소상공인|외국인\s*주민|다문화\s*가정)/;
export function fitOf(text) {
  const t = String(text);
  if (YOUTH.test(t)) return "청년";
  if (UNFIT.test(t)) return "대상 외";
  if (/(누구나|구민|주민|시민|성인|일반|1인\s*가구|직장인)/.test(t)) return "누구나";
  return null;
}
export const isFree = (t) => /(무료|무상|참가비\s*없|free)/i.test(String(t));
// 지난 기간·결과 발표 같은 '이미 끝난' 글 표지
export const CLOSED = /(명단\s*공개|회의록|회의\s*결과|심사\s*결과|개최\s*결과|마감\s*안내|신청\s*마감|접수\s*마감|조기\s*마감|모집\s*마감|결과\s*(안내|공지|발표|알림)|선정\s*결과|서류전형\s*결과|면접\s*(시험|심사|전형)\s*(합격|일정|결과)|합격자|등록\s*안내|임용후보자|당첨자)/;

export function enrich(x, { zone = null, ref } = {}) {
  const hay = [x.title, x.summary, x.place, x.target, x.org, x.cate, x.field].filter(Boolean).join(" ");
  // 머리표 지역([강남/…])이 있으면 그것을 믿고, '기타'면 본문에서만 찾는다(게시판 소재지로 채우지 않음)
  const tagged = x.region ? ({ 강남: "강남", 서초: "서초", 서울: "서울" }[x.region] ?? zoneOf(`${x.region} ${hay}`, x.region === "기타" ? null : "타 자치구")) : undefined;
  return {
    ...x,
    zone: tagged !== undefined ? tagged : zoneOf(hay, zone),
    type: x.type || typeOf(`${x.title} ${x.field || ""} ${x.cate || ""}`),
    fit: fitOf(`${x.title} ${x.target || ""}`),
    free: isFree(`${x.title} ${x.fee || ""} ${x.summary || ""}`),
    closed: CLOSED.test(x.title) || !!(x.period?.end && ref && x.period.end < ref),
  };
}
