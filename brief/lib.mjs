// 국정 상황판 · 브리핑(기회 추적) — 우선순위 점수와 '새 공고' 판정 (의존성 0, 테스트는 test/brief.test.mjs)
// 점수(공개 규칙) = 관심 분야 + 지렛대 + 생활권 + 대상 + 마감 + 최신 + 처음 + 무료
//   관심 분야: 부동산·AI +3 · 정책·참여 +2 · 청년 +1, 두 분야 이상이면 +1. 어느 분야도 아니면 '기타'(접어 둔다)
//   지렛대(유형): 참여·위촉 5 · 커리어/지원·혜택/네트워킹 3 · 특강·배움 2 · 문화·기타 1, 당 게시판의 모집이면 +2
//   생활권: 강남·서초 +3 · 서울 +1 · 다른 자치구 -1     대상: 청년 +2 · 누구나 +1 · 대상 밖(어르신·아동·학부모 등) -3
//   마감: 사흘 안 +2 · 이레 안 +1     최신: 오늘·어제 게시 +1     처음 보는 공고 +1     무료 +1
// 등급: 10점 이상 '최우선', 7~9점 '주목', 그 밖 '일반', 관심 분야 밖은 '기타'. 점수가 같으면 마감이 가까운 순, 그다음 최근 게시 순.
// 왜 지렛대를 가장 크게 두나: 위원·서포터즈·당 직책은 한 번 들어가면 사람과 정보가 계속 들어오는 자리다.

export const GROUPS = ["정당", "강남", "서초", "서울", "중앙", "청년", "자격"];
export const keyOf = (x) => `${x.source}|${x.title}|${x.date}`;
export const LEVER = { "참여·위촉": 5, 커리어: 3, "지원·혜택": 3, 네트워킹: 3, "특강·배움": 2, 문화: 1, 기회: 1 };
const ZONE = { "강남·서초": 3, 강남: 3, 서초: 3, 서울: 1, "타 자치구": -1 };
const FIT = { 청년: 2, 누구나: 1, "대상 외": -3 };
export const LIFE = new Set(["강남·서초", "강남", "서초"]);

// 관심 분야(유빈 님 전문 영역): 부동산 · AI·디지털 · 정책·참여 · 청년. 제목·대상에 적힌 말로만 판정한다(추정 없음)
//   청년은 '청년 대상'이면서 커리어·지원·참여·배움일 때만 — 캔들·비누 만들기 같은 체험 행사는 '기타'로 보낸다
export const DOMAINS = [["realty", "부동산"], ["ai", "AI·디지털"], ["policy", "정책·참여"], ["youth", "청년"]];
export const DOMAIN_LABEL = Object.fromEntries(DOMAINS);
const RX = {
  realty: /부동산|주택|청약|임대차|전세|월세|분양|공인중개|중개사|감정평가|재건축|재개발|정비사업|도시정비|토지|도시계획|도시재생|주거|역세권|리츠|경매|부동산원|건축|(?<![A-Za-z])(LH|SH)(?![A-Za-z])/,
  ai: /인공지능|생성형|챗GPT|데이터|디지털|딥러닝|머신러닝|코딩|소프트웨어|빅데이터|로봇|핀테크|블록체인|프롬프트|개발자|풀스택|과학기술|(?<![A-Za-z])(AI|AX|DX|SW|IT|LLM|GPT|ICT)(?![A-Za-z])/,
  policy: /정책|공청회|토론회|포럼|의회|국회|서포터즈|기자단|모니터단|모니터링|시민참여|주민참여|정책제안|시민제안|입법|자문|평가단|참여단|배심원|원탁|공론|민주주의|거버넌스|연설|대변인|당원|복당|(운영|정책|자문|시민|청년|전문)위원/,
  youthWork: /지원|수당|정책|인턴|채용|취업|창업|장학|교육생|과정|아카데미|멘토|커리어|면접|직무|자격|등록금|금융|자산|부트캠프|LAB|랩|일자리|구직|역량/,
  fluff: /캔들|비누|DIY|원데이|크리스마스|플리마켓|패딩|팥죽|퀴즈|경품|캠페인|버스킹|콘서트|공연|이벤트|아로마|꾸미기/,
};
export function domainsOf(x) {
  const t = [x.title, x.target].filter(Boolean).join(" ");
  const out = [];
  if (RX.realty.test(t)) out.push("realty");
  if (RX.ai.test(t)) out.push("ai");
  if ((RX.policy.test(t) && !RX.fluff.test(t)) || (x.group === "정당" && (x.kind || "opportunity") === "opportunity")) out.push("policy");
  const young = x.fit === "청년" || x.group === "청년" || x.kind === "youth" || /청년|대학생/.test(t);
  if (young && (out.length || ((RX.youthWork.test(t) || ["커리어", "참여·위촉", "지원·혜택"].includes(x.type)) && !RX.fluff.test(t)))) out.push("youth");
  return out;
}
const FOCUS_PT = { realty: 3, ai: 3, policy: 2, youth: 1 };

export function kstDay(ms) { const d = new Date(ms + 9 * 3600e3); return d.toISOString().slice(0, 10); }
const dayDiff = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 864e5);
export function ageDays(date, now) { return date ? dayDiff(kstDay(now), date) : null; }

// 지원기간·행사일이 지났는가(서버 api/_opportunities/feed.mjs 의 expired 와 같은 규칙) — 저장된 화면을 다시 열 때 날이 바뀌었으면 여기서 걸러진다
export function expired(x, today) {
  if (x.period?.end) return x.period.end < today;
  const last = x.when?.end || x.when?.start;
  return !!last && last < today;
}

// 마감(신청 끝) 또는 행사일까지 남은 날. 신청 마감이 있으면 그것, 없으면 행사 시작(이미 시작했으면 끝)
export function deadlineOf(x, now) {
  const today = kstDay(now);
  if (x.period?.end && x.period.end >= today) return { kind: "apply", date: x.period.end, left: dayDiff(x.period.end, today) };
  const w = x.when;
  if (w?.start && w.start >= today) return { kind: "start", date: w.start, left: dayDiff(w.start, today) };
  if (w?.end && w.end >= today) return { kind: "ongoing", date: w.end, left: dayDiff(w.end, today) };
  return null;
}
export function ddayLabel(dl) {
  if (!dl) return null;
  if (dl.kind === "ongoing") return "진행 중";
  if (dl.left === 0) return dl.kind === "apply" ? "오늘 마감" : "오늘";
  return dl.kind === "apply" ? `D-${dl.left}` : dl.left === 1 ? "내일" : `${dl.left}일 뒤`;
}

export function score(x, { now, seen = new Set() } = {}) {
  const age = ageDays(x.date, now);
  const dl = deadlineOf(x, now);
  const d = domainsOf(x);
  const parts = {
    focus: d.length ? Math.max(...d.map((k) => FOCUS_PT[k])) + (d.length > 1 ? 1 : 0) : 0,
    lever: (LEVER[x.type] ?? 1) + (x.group === "정당" && (x.kind || "opportunity") === "opportunity" ? 2 : 0),
    zone: ZONE[x.zone] ?? 0,
    fit: FIT[x.fit] ?? 0,
    urgent: dl?.kind === "apply" ? (dl.left <= 3 ? 2 : dl.left <= 7 ? 1 : 0) : 0,
    fresh: x.kind !== "event" && age != null && age >= 0 && age <= 1 ? 1 : 0, // 행사의 date 는 시작일이라 '새 글'로 치지 않는다
    isNew: seen.size && !seen.has(keyOf(x)) ? 1 : 0,
    free: x.free ? 1 : 0,
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return { total, parts, grade: !d.length ? "etc" : total >= 10 ? "top" : total >= 7 ? "watch" : "normal", age, dl, d };
}
export const GRADE = { top: "최우선", watch: "주목", normal: "일반", etc: "기타" };

// 사람이 읽는 '왜 이 공고인가' — 점수에 실제로 더해진 것만, 큰 것부터
export function reasons(x, s) {
  const r = s.d?.length ? [s.d.map((k) => DOMAIN_LABEL[k]).join("·")] : [];
  if (s.parts.lever >= 5) r.push(x.group === "정당" ? "당 활동" : "참여·위촉");
  if (LIFE.has(x.zone)) r.push(x.zone === "강남·서초" ? "강남·서초" : `${x.zone} 생활권`);
  if (s.parts.fit === 2 && !s.d?.includes("youth")) r.push("청년 대상");
  if (s.parts.urgent) r.push(s.dl.left === 0 ? "오늘 마감" : `${s.dl.left}일 뒤 마감`);
  if (x.free) r.push("무료");
  if (s.parts.fit < 0) r.push("대상 확인");
  return r.slice(0, 3);
}

export function rankItems(items, { now, seen = new Set(), sort = "score" } = {}) {
  const left = (x) => x.s.dl?.left ?? 999;
  return items.map((x) => ({ ...x, s: score(x, { now, seen }) }))
    .sort((a, b) => (sort === "score" ? b.s.total - a.s.total : 0)
      || (sort === "deadline" || sort === "score" ? left(a) - left(b) : 0)
      || (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title, "ko"));
}
// 지난 방문 이후 새로 나타난 공고 수(처음 방문이면 비교 기준이 없으므로 0)
export function newSince(items, seen) { return seen.size ? items.filter((x) => !seen.has(keyOf(x))).length : 0; }
