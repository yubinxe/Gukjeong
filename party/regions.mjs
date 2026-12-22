// 광역 16곳(전남광주통합특별시 2026-07-01 출범 · 민주당도 2026-08-15 통합시당으로 첫 위원장 선출) · 시군구 이름 (의존성 0) — 화면(지역 고르기)과 서버(제목 판정)가 함께 쓴다
//   인천은 2026-07-01 개편(제물포구·영종구·서해구·검단구) 반영. 일반구(수원시 장안구 등)는 시로 묶는다.
//   org: 제목에서 그 시도당을 가리키는 표기 · re: 제목에서 그 지역을 가리키는 표기 · site: 시도당 누리집(중앙당 '시도당 찾기' 기준)
const L = (s) => s.split(" ");
export const SIDO = [
  { id: "seoul", name: "서울", org: "서울시당", re: /서울/, site: "https://seoul.theminjoo.kr/", board: "https://seoul.theminjoo.kr/bbs/board.php?bo_table=s2_2", areas: L("종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구") },
  { id: "gyeonggi", name: "경기", org: "경기도당", re: /경기(?!\s*(장\b|장에|력|침체|회복|부양|전망|둔화|동향|지표|순환|대응|하강|상승|불황))/, site: "https://www.minjookg.kr/", areas: L("수원시 성남시 의정부시 안양시 부천시 광명시 평택시 동두천시 안산시 고양시 과천시 구리시 남양주시 오산시 시흥시 군포시 의왕시 하남시 용인시 파주시 이천시 안성시 김포시 화성시 광주시 양주시 포천시 여주시 연천군 가평군 양평군") },
  { id: "incheon", name: "인천", org: "인천시당", re: /인천/, site: "https://incheon.theminjoo.kr/", areas: L("제물포구 영종구 미추홀구 연수구 남동구 부평구 계양구 서해구 검단구 강화군 옹진군") },
  { id: "gangwon", name: "강원", org: "강원도당", re: /강원/, site: "https://www.gwminjoo.kr/", areas: L("춘천시 원주시 강릉시 동해시 태백시 속초시 삼척시 홍천군 횡성군 영월군 평창군 정선군 철원군 화천군 양구군 인제군 고성군 양양군") },
  { id: "daejeon", name: "대전", org: "대전시당", re: /대전(?!환|제)/, site: "https://daejeon.theminjoo.kr/", areas: L("동구 중구 서구 유성구 대덕구") },
  { id: "sejong", name: "세종", org: "세종시당", re: /세종(?!대왕|문화|대로|대학|호텔)/, site: "https://sejong.theminjoo.kr/", areas: L("세종시") },
  { id: "chungbuk", name: "충북", org: "충북도당", re: /충북|충청북도/, site: "https://chungbuk.theminjoo.kr/", areas: L("청주시 충주시 제천시 보은군 옥천군 영동군 증평군 진천군 괴산군 음성군 단양군") },
  { id: "chungnam", name: "충남", org: "충남도당", re: /충남|충청남도/, site: "https://chungnam.theminjoo.kr/", areas: L("천안시 공주시 보령시 아산시 서산시 논산시 계룡시 당진시 금산군 부여군 서천군 청양군 홍성군 예산군 태안군") },
  { id: "jngj", name: "전남광주", org: "전남광주통합특별시당", re: /전남|전라남도|광주/, site: "https://jnminjoo.kr/", areas: L("동구 서구 남구 북구 광산구 목포시 여수시 순천시 나주시 광양시 담양군 곡성군 구례군 고흥군 보성군 화순군 장흥군 강진군 해남군 영암군 무안군 함평군 영광군 장성군 완도군 진도군 신안군") },
  { id: "jeonbuk", name: "전북", org: "전북도당", re: /전북|전라북도/, site: "https://jeonbuk.theminjoo.kr/", areas: L("전주시 군산시 익산시 정읍시 남원시 김제시 완주군 진안군 무주군 장수군 임실군 순창군 고창군 부안군") },
  { id: "daegu", name: "대구", org: "대구시당", re: /대구(?!탕)/, site: "http://theminjoodaegu.co.kr/", areas: L("중구 동구 서구 남구 북구 수성구 달서구 달성군 군위군") },
  { id: "gyeongbuk", name: "경북", org: "경북도당", re: /경북|경상북도/, site: "http://theminjookb.kr/", areas: L("포항시 경주시 김천시 안동시 구미시 영주시 영천시 상주시 문경시 경산시 의성군 청송군 영양군 영덕군 청도군 고령군 성주군 칠곡군 예천군 봉화군 울진군 울릉군") },
  { id: "busan", name: "부산", org: "부산시당", re: /부산(?!물)/, site: "https://busan.theminjoo.kr/", areas: L("중구 서구 동구 영도구 부산진구 동래구 남구 북구 해운대구 사하구 금정구 강서구 연제구 수영구 사상구 기장군") },
  { id: "ulsan", name: "울산", org: "울산시당", re: /울산/, site: "https://ulsan.theminjoo.kr/", areas: L("중구 남구 동구 북구 울주군") },
  { id: "gyeongnam", name: "경남", org: "경남도당", re: /경남|경상남도/, site: "http://www.minjoogn.or.kr/", areas: L("창원시 진주시 통영시 사천시 김해시 밀양시 거제시 양산시 의령군 함안군 창녕군 고성군 남해군 하동군 산청군 함양군 거창군 합천군") },
  { id: "jeju", name: "제주", org: "제주도당", re: /제주/, site: "http://www.goodjeju.org/", areas: L("제주시 서귀포시") },
];
export const sidoById = (id) => SIDO.find((s) => s.id === id) || null;

// 제목이 가리키는 시도(없으면 []). '경기 광주'는 경기, 시도당 이름은 그 시도로만
export function sidoOf(title) {
  const t = String(title).replace(/경기\s*(도\s*)?광주(시)?/g, "경기").replace(/경기\s*광주(시)?/g, "경기");
  return SIDO.filter((s) => s.re.test(t)).map((s) => s.id);
}

// 시도당 이름이 제목에 있으면 그 시도만('서울 잔류하면… 민주당 부산' → 부산), 없으면 지역 이름으로
export function sidoOfOrg(title) {
  const t = String(title);
  const org = SIDO.filter((s) => (s.id === "jngj" ? /(전남광주|전남·광주|광주·전남)\S*시당|(?<!경기\s?)광주시당|전남도당/ : new RegExp(`${s.org}|민주당?\\s*${s.name}(?![가-힣]*(지사|시장))`)).test(t)).map((s) => s.id);
  return org.length ? org : sidoOf(t);
}

// 지역(시군구) 판정: 이름에서 시·군·구를 뗀 줄기로 찾되, 한 글자 줄기(중·동·서·남·북구)나 여러 시도에 있는 이름은
//   제목에 시도 이름이 함께 있어야 인정한다(부산 서구 ≠ 대전 서구)
const stemOf = (a) => { const s = a.replace(/(시|군|구)$/, ""); return s.length >= 2 ? s : a; };
const NAMES = SIDO.flatMap((s) => s.areas.map((a) => ({ sido: s.id, a, stem: stemOf(a) })));
// 줄기가 흔한 낱말·다른 지명과 겹치는 곳은 '시·군·구'까지 붙은 이름이나 시도 이름이 있어야 한다
const COMMON = new Set(["광주", "고성", "강서", "남해", "동해", "구리", "양산", "공주", "부여", "영주", "사상", "금정", "수영", "화성", "고령", "보성", "강진", "진도", "완도", "함평", "상주", "김제", "기장", "하동", "정선", "안성", "이천", "여주", "장수", "강화", "의성", "장성", "무안", "중랑", "서해", "남동", "연수", "달성", "음성", "인제", "해남", "예산", "강남", "강북", "강동", "태안", "제주"]);
export function areaMatcher(sidoId, area) {
  const s = sidoById(sidoId);
  if (!s || !s.areas.includes(area)) return null;
  const stem = stemOf(area);
  const strict = stem === area || COMMON.has(stem) || NAMES.filter((n) => n.stem === stem).length > 1;
  const full = new RegExp(`${area}(?!당|민)`), short = new RegExp(`${stem}(?![성탈])`);
  const shared = NAMES.filter((n) => n.a === area).length > 1;
  return (title) => {
    const t = String(title);
    if (strict) return shared ? full.test(t) && s.re.test(t) : full.test(t) || (stem !== area && short.test(t) && s.re.test(t.replace(new RegExp(stem, "g"), "")));
    return short.test(t);
  };
}
