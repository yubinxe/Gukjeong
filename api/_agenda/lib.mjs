// 여성·청년 현안 — 쟁점(주제)별로 보도 · 국회 입법예고 · 부처 보도자료를 나눠 본다 (의존성 0, 테스트: test/agenda.test.mjs)
// 원칙: 쟁점은 제목에서 읽히는 말로만 붙인다. 해석·평가를 덧붙이지 않는다. 같은 소식은 한 건.
import { GN } from "../_watch/lib.mjs";

export const TOPICS = [
  { id: "equal", side: "women", label: "성평등·대표성", note: "성별임금격차 · 채용 · 정치 대표성",
    re: /(성평등|양성평등|성차별|성별\s*(임금|격차|균형)|임금\s*공시|유리천장|여성\s*(임원|공천|할당|대표성|정치|위원|리더|CEO|친화)|비동의|차별금지)/, q: "(성평등 OR 성별임금격차 OR 고용평등임금공시제 OR 여성 대표성)" },
  { id: "work", side: "women", label: "일·경력", note: "경력단절 · 육아휴직 · 여성 고용",
    re: /(경력\s*단절|경력\s*보유|새일센터|육아\s*휴직|육아기|경력온|경력유보|여성\s*(고용|일자리|취업|창업|기업|근로|노동|과학|인력|농업인)|모성\s*보호|워킹맘|유연\s*근무|남녀\s*고용)/, q: "(경력단절여성 OR 육아휴직 OR 여성 고용 OR 여성 일자리)" },
  { id: "care", side: "women", label: "돌봄·출산", note: "보육 · 아이돌봄 · 임신·출산 · 한부모",
    re: /(돌봄|보육|어린이집|유보\s*통합|출산|저출생|저출산|난임|임신|산후|산모|한부모|양육비|아동\s*수당|부모\s*급여|늘봄)/, q: "(아이돌봄 OR 보육 OR 저출생 OR 난임 OR 양육비 OR 한부모)" },
  { id: "safe", side: "women", label: "안전·폭력 대응", note: "교제폭력 · 스토킹 · 디지털 성범죄",
    re: /(교제\s*폭력|데이트\s*폭력|스토킹|성폭력|성범죄|성폭행|성희롱|성착취|딥페이크|불법\s*촬영|가정\s*폭력|여성\s*폭력|여성\s*안전|피해자\s*보호명령|친밀한\s*관계|위안부)/, q: "(교제폭력 OR 스토킹 OR 디지털성범죄 OR 가정폭력 OR 딥페이크) (대책 OR 법안 OR 지원)" },
  { id: "house", side: "youth", label: "청년 주거", note: "전월세 · 공공임대 · 전세사기 · 청약",
    re: /((청년|대학생|사회초년생|신혼).{0,16}(주거|주택|월세|전세|임대|청약|기숙사|버팀목|디딤돌\s*대출|분양)|(주거|주택|월세|전세|임대|청약|기숙사).{0,16}(청년|대학생|사회초년생|신혼)|전세\s*사기)/, q: "청년 (주거 OR 월세 OR 전세 OR 공공임대 OR 청약 OR 전세사기)" },
  { id: "job", side: "youth", label: "청년 일자리", note: "고용률 · 쉬었음 · 인턴 · 채용",
    re: /(쉬었음|청년.{0,14}(고용|일자리|취업|채용|실업|인턴|구직|일경험|니트|창업|노동)|(고용|일자리|취업|채용|실업|구직|창업).{0,14}청년|신입\s*채용|공채)/, q: "청년 (고용 OR 일자리 OR 쉬었음 OR 취업 OR 구직)" },
  { id: "asset", side: "youth", label: "자산·생활비", note: "청년미래적금 · 학자금 · 등록금 · 부채",
    re: /(청년.{0,14}(적금|자산|저축|계좌|대출|빚|부채|금융|수당|교통|연금|기본소득|소득|식비|빈곤)|(적금|자산|부채|금융|수당|빈곤).{0,12}청년|학자금|등록금|천원의\s*아침)/, q: "(청년미래적금 OR 청년도약계좌 OR 학자금대출 OR 등록금 OR 청년 부채)" },
  { id: "life", side: "youth", label: "마음건강·참여", note: "고립·은둔 · 군 · 청년정책 참여",
    re: /(고립\s*[·‧]?\s*은둔|은둔\s*청년|고립\s*청년|가족\s*돌봄\s*청년|자립\s*준비\s*청년|청년.{0,12}(마음|정신|우울|자살|건강|정책|참여|위원회|정치|기본법|의\s*날|문화|예술|지원|세대|센터|간담회|농업|농)|2030\s*(세대|청년)|MZ|장병|병사)/i, q: "(고립은둔청년 OR 자립준비청년 OR 청년정책 OR 청년 마음건강 OR 청년위원회)" },
];
export const topicById = (id) => TOPICS.find((t) => t.id === id) || null;
// 한 글이 두 쟁점에 걸리면 둘 다(예: '한부모 청년 월세') — 단, 세 개 이상이면 앞의 둘
export const topicsOf = (title) => TOPICS.filter((t) => t.re.test(String(title).replace(/성평등\s*가족\s*(부|위원회)|성평등부/g, ""))).map((t) => t.id).slice(0, 2);

// 광고·연예·해외 단신·지자체 단순 홍보처럼 정책 현안이 아닌 글
const NOISE = /(운세|별자리|드라마|예능|배우|아이돌|걸그룹|열애|결혼식|득녀|득남|맛집|할인|이벤트\s*당첨|분양\s*(홍보|안내)|특가|코스피|주가|상한가|\[포토\]|\[부고\]|\[인사\]|화보|컴백|이혼|김동성)/;
// 개인 형사사건 단신·기부·수상·신청 요령 글은 '현안'이 아니다 — 다만 제목에 제도·통계가 함께 있으면 남긴다
const INCIDENT = /(징역|집유|집행유예|실형|항소심|[12]심|구속|체포|송치|벌금형|피의자|입건|검거|감형|선처|재판\s*앞둔|미지급.\s*\S+,)/;
const PROMO = /(성금|기부|후원|기탁|전달식|봉사|수상|표창|우수\s*기관|최우수|최고\s*등급|[A-Z]등급|업무\s*협약|MOU|만남의\s*날|수료식|송년|따뜻한|시상|공모전|\d+\s*가구\s*지원|인터뷰\s*끝)/;
const HOWTO = /(총정리|꿀팁|신청\s*방법|자격\s*조건|알아보기|환급|세테크|PICK|https?:)/i;
const SUBSTANCE = /(법안|개정|대책|제도|정책|통계|급증|늘었|감소|보호명령|국회|정부|예산)/;
export const isNoise = (t) => NOISE.test(t) || HOWTO.test(t) || ((INCIDENT.test(t) || PROMO.test(t)) && !SUBSTANCE.test(t));

export const NEWS = TOPICS.map((t) => ({ id: `gn-${t.id}`, group: "언론 검색", name: `검색 · ${t.label}`, type: "rss", days: 7, url: GN(`${t.q} when:7d`) }));
// 부처: 성평등가족부 보도자료 · 고용노동부 정책자료(RSS) · 국토교통부 보도자료(RSS). 쟁점 표현이 제목에 있는 글만 남긴다(성평등가족부는 전부)
export const GOV = [
  { id: "mogef", group: "부처", name: "성평등가족부", type: "board", all: true, url: "https://www.mogef.go.kr/nw/rpd/nw_rpd_s001.do?mid=news405" },
  { id: "moel", group: "부처", name: "고용노동부", type: "rss", official: true, url: "https://www.moel.go.kr/rss/policy.do", home: "https://www.moel.go.kr/" },
  { id: "molit", group: "부처", name: "국토교통부", type: "rss", official: true, url: "https://www.molit.go.kr/dev/board/board_rss.jsp?rss_id=NEWS", home: "https://www.molit.go.kr/" },
];

// ── 국회 입법예고: 법률 이름으로 쟁점을 가른다(제목이 '○○법 일부개정법률안'뿐이라 내용은 원문에서 확인) ──
const LAWS = [
  ["equal", /(양성평등기본법|남녀고용평등|성별영향평가|성별임금|(?<!연령)차별금지|(?<!불)평등법)/],
  ["work", /(경력단절여성|여성경제활동|고용보험법|근로기준법|여성기업|일·?\s*가정)/],
  ["care", /(영유아보육|유아교육법|아이돌봄|아동수당|모자보건|한부모|양육비|저출산|저출생|아동복지|건강가정|가족친화|부모급여)/],
  ["safe", /(스토킹|성폭력|가정폭력|여성폭력|성매매|교제폭력|청소년성보호|청소년의\s*성보호|가사소송|위안부)/],
  ["house", /(주거기본법|주택임대차|전세사기|공공주택|민간임대|주택도시기금|청년.*주거)/],
  ["job", /(청년고용|직업안정|국민\s*평생\s*직업능력|구직자|채용절차)/],
  ["asset", /(학자금|한국장학재단|고등교육법|청년.*(자산|적금)|서민의\s*금융)/],
  ["life", /(청년기본법|고립|은둔|자립준비|청소년복지|정신건강증진|자살예방|병역법|군인.*복지)/],
];
export const lawTopics = (title) => LAWS.filter(([, re]) => re.test(title)).map(([id]) => id);
const PAL = "https://pal.assembly.go.kr/napal/lgsltpa/lgsltpaOngoing/list.do";
export const BILLS = { id: "pal", group: "국회", name: "국회 입법예고", url: PAL };
const strip = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&middot;/g, "·").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
export function parseBills(html) {
  const body = String(html).split("<tbody")[1] || "";
  return [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(([, r]) => {
    const a = r.match(/href="([^"]*lgsltpaOngoing\/view\.do\?[^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) return null;
    const full = strip(a[2]), sp = full.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    return {
      no: r.match(/<td[^>]*>\s*(\d{7})\s*<\/td>/)?.[1] || null, title: sp ? sp[1] : full, sponsor: sp ? sp[2] : null,
      committee: strip(r.match(/class="board_text"[^>]*>([\s\S]*?)<\/td>/)?.[1]) || null, link: new URL(a[1].replace(/&amp;/g, "&"), PAL).href,
    };
  }).filter(Boolean);
}
