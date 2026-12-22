// 민주당 동향 — 중앙(중앙당 · 지도부) · 광역(시도당 16곳) · 지역(시군구) 세 층 (의존성 0, 테스트: test/party.test.mjs)
import { GN } from "../_watch/lib.mjs";
import { SIDO, sidoById, sidoOf, sidoOfOrg, areaMatcher } from "../../party/regions.mjs";
export { SIDO, sidoById, sidoOf, sidoOfOrg, areaMatcher };

const list = (brd) => `https://theminjoo.kr/main/sub/news/list.php?brd=${brd}`;
export const CENTRAL = [
  { id: "brief", group: "당 공식", name: "논평·브리핑", type: "board", url: list(11) },
  { id: "lead", group: "당 공식", name: "모두발언", type: "board", url: list(230) },
  { id: "press", group: "당 공식", name: "보도자료", type: "board", url: list(188) },
  { id: "notice", group: "당 공식", name: "공지", type: "board", url: list(1) },
  { id: "gn-lead", group: "언론 검색", name: "검색 · 지도부", type: "rss", days: 3, url: GN("더불어민주당 (최고위원회의 OR 당대표 OR 원내대표 OR 지도부) when:2d") },
  { id: "gn-policy", group: "언론 검색", name: "검색 · 정책·입법", type: "rss", days: 4, url: GN("민주당 (당론 OR 정책위 OR 당정협의 OR 법안) when:3d") },
  { id: "gn-wy", group: "언론 검색", name: "검색 · 여성·청년위원회", type: "rss", days: 14, url: GN("민주당 (전국여성위원회 OR 전국청년위원회 OR 여성위원장 OR 청년위원장 OR 대학생위원회) when:14d") },
];
// 광역 한눈에: 열 갈래로 나눠 묻는다(한 번에 16곳을 물으면 100건 상한에 큰 시도가 자리를 다 차지한다)
const orgs = (ids) => ids.map((id) => { const s = sidoById(id); return s.id === "jngj" ? "전남광주 시당 OR 광주시당 OR 전남도당" : s.org; }).join(" OR ");
export const METRO = [["seoul", "incheon"], ["gyeonggi"], ["gangwon", "jeju"], ["daejeon", "sejong"], ["chungbuk"], ["chungnam"], ["jngj"], ["jeonbuk"], ["daegu", "gyeongbuk"], ["busan", "ulsan", "gyeongnam"]]
  .map((ids, i) => ({ id: `gn-metro${i + 1}`, sidos: ids, group: "언론 검색", name: `검색 · ${ids.map((x) => sidoById(x).name).join("·")}`, type: "rss", days: 14, url: GN(`민주당 (${orgs(ids)}) when:14d`) }));

export function sidoSources(id) {
  const s = sidoById(id);
  const q = s.id === "jngj" ? "(전남광주통합특별시당 OR 광주시당 OR 전남도당)" : s.org;
  return [
    { id: "site", group: "당 공식", name: `${s.org} 누리집`, type: "board", url: s.board || s.site, home: s.site },
    { id: "gn-org", group: "언론 검색", name: `검색 · ${s.org}`, type: "rss", days: 30, url: GN(`민주당 ${q} when:30d`) },
    { id: "gn-sido", group: "언론 검색", name: `검색 · 민주당 ${s.name}`, type: "rss", days: 7, url: GN(`더불어민주당 ${s.name} when:7d`) },
  ];
}
export function areaSources(sidoId, area, member) {
  const s = sidoById(sidoId), stem = area.replace(/(시|군|구)$/, "");
  const place = stem.length >= 2 ? `(${area} OR ${stem})` : `${s.name} ${area}`;
  const out = [
    { id: "gn-area", group: "언론 검색", name: `검색 · ${area} 민주당`, type: "rss", days: 30, url: GN(`민주당 ${place} when:30d`) },
    { id: "gn-council", group: "언론 검색", name: `검색 · ${area} 의정·현안`, type: "rss", days: 14, url: GN(`${stem.length >= 2 ? area : `${s.name} ${area}`} (의회 OR 국회의원 OR 예산 OR 특별교부세) when:14d`) },
  ];
  if (member) out.unshift({ id: "gn-member", group: "언론 검색", name: `검색 · ${member} 의원`, type: "rss", days: 30, url: GN(`"${member}" 의원 when:30d`) });
  return out;
}

// 해외의 '민주당'(미국·일본 등)은 뺀다
const ABROAD = /(美|미국|日|일본|대만|홍콩|태국|트럼프|바이든|해리스|뉴섬|맘다니|뉴욕|캘리포니아|텍사스|공화당|美\s*상원|연방\s*(상|하)원|입헌민주당|국민민주당)/;
// 다른 당이 주어인 글('국힘 경기도당 …')은 시도당·지역 소식에서 뺀다 — 중앙에서는 상대 당 반응도 동향이므로 남긴다
const OTHERS = "국힘|국민의힘|조국혁신당|조국\\s?혁신당|혁신당|개혁신당|진보당|진보|정의당|기본소득당|사회민주당";
// 이름이 앞에 온 글('홍길동 조국혁신당 충남도당위원장')도 — 단 '민주당 …시도당'이 함께 있으면 남긴다
const OTHER_ORG = new RegExp(`(${OTHERS})\\s*[가-힣·]{2,9}(시당|도당)`), OURS = /(?<!사회)민주(당)?\s*[가-힣·]{2,9}(시당|도당)/;
const OTHER_HEAD = new RegExp(`^\\s*(\\[[^\\]]*\\]\\s*)?(${OTHERS}|野)`);
export const RIVAL = { test: (t) => OTHER_HEAD.test(t) || (OTHER_ORG.test(t) && !OURS.test(t)) };
export const isParty = (t) => /(민주당|민주\b|민주[,·…\s'’"”]|與|여당|당정|당대표|원내대표|최고위|시당|도당|지역위|전국여성위|전국청년위|여성위원장|청년위원장)/.test(t) && !(ABROAD.test(t) && !/(더불어|與|여야|국힘|국민의힘)/.test(t));

// 성격: 보좌진이 바로 나눠 볼 수 있게 — 제목 기준, 위에서부터 먼저 걸리는 것
export const KINDS = [
  { id: "org", label: "조직·인사", re: /(위원장\s*(에\s|으로|선출|당선|선거|임명|취임|공모|인선)|당원대회|전당대회|발대식|출범|임명|위촉|선출|당직|인선|공천|경선|입당|탈당|제명|징계|윤리심판|복당|지역위원회|지역위\s*(개편|선출)|컷오프|사고\s*지역)/ },
  { id: "policy", label: "정책·입법", re: /(법안|발의|개정안|제정안|특별법|(기본|특별|진흥|보호|방지|지원)법|\d법안|당론|정책|당정|공약|본회의|상임위|법사위|예산|추경|세제|입법|국정과제|조례|TF|특교세|특별교부세|국비)/ },
  { id: "field", label: "현장·민생", re: /(간담회|현장|방문|민생|봉사|토론회|공청회|설명회|캠페인|협약|점검|의정보고|타운홀|경청)/ },
  { id: "spar", label: "공방·논평", re: /(비판|규탄|촉구|반발|논평|사과|고발|의혹|공방|직격|맹폭|질타|맞불|충돌|탄핵|특검|책임론|책임\s*(져|공방|회피|추궁)|사퇴|해명|반박|일축|유감|날\s*선|날\s*세워|작심|자성|사죄)/ },
];
export const KIND_LABEL = { ...Object.fromEntries(KINDS.map((k) => [k.id, k.label])), etc: "그 밖" };
export const kindOf = (t) => KINDS.find((k) => k.re.test(t))?.id || "etc";
export const isWomenYouth = (t) => /(여성위|청년위|여성위원장|청년위원장|대학생위|여성\s*당원|청년\s*당원|성평등|여성\s*(공천|정치)|청년\s*(공천|정치|정책))/.test(t);
