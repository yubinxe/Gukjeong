// 탐색의 단일 원본 — 위쪽 탭 줄 · 전체 메뉴 · 아래 탭 막대가 모두 이 표에서 나온다 (의존성 0).
//   서버 쪽(scripts/integrate.mjs)은 이 표로 HTML 을 만들고, 화면(shell.js)은 같은 표로 '아래 탭 고르기'를 그린다.
//   화면을 빼고 싶으면 지우지 말고 top:false(위쪽 줄에서만 숨김) 또는 DEFAULT_TABS 에서 뺀다 — 전체 메뉴에는 늘 남는다.
// 묶음: 보도 → 의정 → 시장 → 기회 → 해외 → 검증. '출처 분석'은 보도를 읽는 잣대라 맨 오른쪽에 고정(pin).
// view 가 있는 항목은 운영 app.js 가 다루는 보기, 없는 항목은 모듈 페이지.
export const NAV_V = "4";
export const NAV = [
  { g: "보도", items: [
    { id: "home", href: "./", view: "home", label: "종합 상황판", short: "종합", sub: "오늘 가장 많이 다룬 사안 · 시장 · 신호" },
    { id: "briefing", href: "/briefing/", label: "오늘의 브리핑", short: "요약", sub: "뉴스 요약 · AI 해석 · 묻고 답하기", top: false },
  ] },
  { g: "의정", items: [
    { id: "party", href: "/party/", label: "민주당", short: "민주당", sub: "중앙 · 광역 · 지역 동향 · 보고용 복사" },
    { id: "agenda", href: "/agenda/", label: "여성·청년", short: "여성·청년", sub: "성평등 · 돌봄 · 안전 · 주거 · 일자리 현안과 입법" },
    { id: "policy", href: "?v=policy", view: "policy", label: "입법·정책", short: "입법", sub: "입법예고 · 국회 일정 · 보도자료" },
    { id: "officials", href: "/officials/", label: "공직자 재산 동향", short: "재산", sub: "국회의원 재산공개 · 지역 분포 · 대수 비교" },
  ] },
  { g: "시장", items: [
    { id: "economy", href: "?v=economy", view: "economy", label: "경제", short: "경제", sub: "시장 분석 · 우량주 · 한국은행 지표 · 이슈노트" },
    { id: "realty", href: "?v=realty", view: "realty", label: "부동산 동향", short: "부동산", sub: "가격 · 미분양 · 금리 · 주간 보도" },
    { id: "elections", href: "/elections/", label: "선거 후 시장", short: "선거", sub: "선거 뒤 코스피·환율 변동성 · 1992년 이후 26번" },
  ] },
  { g: "기회", items: [
    { id: "brief", href: "/brief/", label: "데일리 브리핑", short: "브리핑", sub: "실시간 기회 추적 · 우선순위 · 새 공고" },
    { id: "ask", href: "/ask/", label: "기회 묻기", short: "묻기", sub: "수집한 공고에 묻고 답하기 · 마감·장소·요지" },
    { id: "startup", href: "/startup/", label: "스타트업", short: "스타트업", sub: "투자 유치 · 상장·인수 · 지원사업 · 통계로 읽기" },
  ] },
  { g: "해외", items: [
    { id: "global", href: "?v=global", view: "global", label: "해외 토픽", short: "해외", sub: "미국 · 미·중 · 전쟁 · 세계 경제" },
    { id: "world", href: "?v=world", view: "world", label: "세계가 본 한국", short: "외신", sub: "해외 언론 보도" },
    { id: "compare", href: "?v=compare", view: "compare", label: "국내외 보도 비교", short: "비교", sub: "같은 사안, 국내와 해외의 차이" },
  ] },
  { g: "검증", items: [
    { id: "sources", href: "?v=sources", view: "sources", label: "출처 분석", short: "출처", sub: "매체 분포 · 통신사 의존도", pin: true },
  ] },
];
export const ITEMS = NAV.flatMap((g) => g.items);
export const byId = (id) => ITEMS.find((x) => x.id === id) || null;

// 아래 탭 막대: 다섯 칸 + 더보기. 사람마다 '전체 메뉴 → 아래 탭 고르기'로 바꿀 수 있고, 고른 것은 그 기기에만 저장된다.
export const TAB_MAX = 5;
export const DEFAULT_TABS = ["home", "party", "agenda", "economy", "brief"];
export const ICONS = {
  home: '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="4"/><rect x="13" y="10" width="7" height="10"/><rect x="4" y="13" width="7" height="7"/>',
  briefing: '<path d="M5 4h14v16H5z"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>',
  party: '<path d="M4 20h16"/><path d="M5.5 20V10.5h13V20"/><path d="M4 10.5L12 5l8 5.5"/><path d="M9.5 20v-6M14.5 20v-6"/>',
  agenda: '<circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="9.5" r="2.3"/><path d="M3 19.5c0-3.3 2.4-5.5 5.5-5.5s5.5 2.2 5.5 5.5"/><path d="M15.8 14.4c2.9-.3 5.2 1.6 5.2 4.6"/>',
  policy: '<path d="M7 4h8l4 4v12H7z"/><path d="M15 4v4h4"/><path d="M10 12.5h6M10 16h6"/>',
  officials: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5"/>',
  economy: '<path d="M4 19h16"/><path d="M5 15l4-4 3 3 6-7"/><path d="M14 7h4v4"/>',
  realty: '<path d="M3 11l9-7 9 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
  elections: '<path d="M5 11h14v9H5z"/><path d="M8 11V4h8v7"/><path d="M10 15h4"/>',
  brief: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  ask: '<path d="M4 5h16v11H10l-4 4v-4H4z"/><path d="M9.5 9a2.5 2.5 0 1 1 3.2 2.4c-.5.2-.7.6-.7 1.1"/><path d="M12 14.6v.2"/>',
  startup: '<path d="M12 20v-9"/><path d="M12 13c0-3.6-2.4-6-6.5-6 0 3.8 2.4 6 6.5 6z"/><path d="M12 11c0-3.6 2.4-6 6.5-6 0 3.8-2.4 6-6.5 6z"/>',
  global: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16"/><path d="M12 4c2.4 2.2 3.6 4.9 3.6 8s-1.2 5.8-3.6 8c-2.4-2.2-3.6-4.9-3.6-8s1.2-5.8 3.6-8z"/>',
  world: '<path d="M4 5h16v11H11l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  compare: '<path d="M4 5h6v14H4zM14 5h6v14h-6z"/>',
  sources: '<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/><path d="M8.5 11h5"/>',
};
export const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>`;
// 저장된 값이 낡았거나 깨졌어도 늘 1~5칸: 없는 화면·중복은 버리고, 비면 기본값
export function cleanTabs(ids) {
  const out = [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => byId(id)).slice(0, TAB_MAX);
  return out.length ? out : [...DEFAULT_TABS];
}
// abs: app.js 가 없는 모듈 페이지용(절대 주소, data-view 없음)
export const absHref = (x) => (x.href === "./" ? "/" : x.href.startsWith("?") ? `/${x.href}` : x.href);
export function tabLink(id, { abs = false } = {}) {
  const x = byId(id);
  const label = x.short !== x.label ? ` aria-label="${x.label}"` : "";
  return `<a href="${abs ? absHref(x) : x.href}"${x.view && !abs ? ` data-view="${x.view}"` : ""}${label}>${icon(id)}<span>${x.short}</span></a>`;
}
