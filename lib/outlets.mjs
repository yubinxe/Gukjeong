// 언론사 표기 정규화: 피드에 도메인으로 찍혀 오는 출처를 독자가 아는 매체명으로 바꾼다
// 포털(다음·네이트 등)은 기사를 옮겨 실을 뿐 매체가 아니므로 대표 출처와 언론사 수에서 뺀다

const DOMAINS = {
  'chosun.com': '조선일보', 'biz.chosun.com': '조선비즈', 'tvchosun.com': 'TV조선',
  'joongang.co.kr': '중앙일보', 'joins.com': '중앙일보', 'donga.com': '동아일보', 'ichannela.com': '채널A',
  'hani.co.kr': '한겨레', 'khan.co.kr': '경향신문', 'hankookilbo.com': '한국일보', 'seoul.co.kr': '서울신문',
  'kmib.co.kr': '국민일보', 'segye.com': '세계일보', 'munhwa.com': '문화일보', 'naeil.com': '내일신문',
  'yna.co.kr': '연합뉴스', 'yonhapnewstv.co.kr': '연합뉴스TV', 'newsis.com': '뉴시스', 'news1.kr': '뉴스1',
  'kbs.co.kr': 'KBS', 'imbc.com': 'MBC', 'imnews.imbc.com': 'MBC', 'sbs.co.kr': 'SBS', 'jtbc.co.kr': 'JTBC',
  'ytn.co.kr': 'YTN', 'mbn.co.kr': 'MBN', 'ebs.co.kr': 'EBS', 'obsnews.co.kr': 'OBS',
  'mk.co.kr': '매일경제', 'hankyung.com': '한국경제', 'sedaily.com': '서울경제', 'mt.co.kr': '머니투데이',
  'edaily.co.kr': '이데일리', 'fnnews.com': '파이낸셜뉴스', 'asiae.co.kr': '아시아경제', 'heraldcorp.com': '헤럴드경제',
  'ajunews.com': '아주경제', 'etoday.co.kr': '이투데이', 'newspim.com': '뉴스핌', 'inews24.com': '아이뉴스24',
  'etnews.com': '전자신문', 'zdnet.co.kr': '지디넷코리아', 'bloter.net': '블로터', 'dt.co.kr': '디지털타임스',
  'asiatoday.co.kr': '아시아투데이', 'dailian.co.kr': '데일리안', 'nocutnews.co.kr': '노컷뉴스',
  'ohmynews.com': '오마이뉴스', 'pressian.com': '프레시안', 'mediatoday.co.kr': '미디어오늘', 'sisain.co.kr': '시사IN',
  'busan.com': '부산일보', 'kookje.co.kr': '국제신문', 'imaeil.com': '매일신문', 'kbmaeil.com': '경북매일',
  'yeongnam.com': '영남일보', 'kwnews.co.kr': '강원일보', 'kado.net': '강원도민일보', 'kyeongin.com': '경인일보',
  'joongdo.co.kr': '중도일보', 'jnilbo.com': '전남일보', 'kjdaily.com': '광주매일신문', 'jjan.kr': '전북일보',
  'knnews.co.kr': '경남신문', 'idomin.com': '경남도민일보', 'jejunews.com': '제주일보',
  'korea.kr': '정책브리핑', 'koreaherald.com': '코리아헤럴드', 'koreatimes.co.kr': '코리아타임스',
  'm-economynews.com': 'M이코노미뉴스', 'kbc.tv': 'KBC광주방송', 'g-enews.com': '글로벌이코노믹',
  'seoulfn.com': '서울파이낸스', 'sentv.co.kr': '서울경제TV', 'einfomax.co.kr': '연합인포맥스',
  'kyeonggi.com': '경기일보', 'weeklytoday.com': '위클리오늘', 'sisajournal.com': '시사저널', 'kukinews.com': '쿠키뉴스',
  'bbc.com': 'BBC 코리아', 'voakorea.com': 'VOA 한국어', 'cbs.co.kr': 'CBS', 'tbs.seoul.kr': 'TBS',
};
// 피드가 영문 이름으로 주는 경우
const NAMES = { Chosunbiz: '조선비즈', 'chosun.com': '조선일보', 'Korea JoongAng Daily': '코리아중앙데일리', 'The Korea Herald': '코리아헤럴드', 'The Korea Times': '코리아타임스' };

const PORTAL_NAMES = { 'daum.net': '다음뉴스', 'nate.com': '네이트뉴스', 'msn.com': 'MSN', 'zum.com': '줌', 'naver.com': '네이버뉴스' };
const PORTALS = /(^|\.)(daum\.net|nate\.com|msn\.com|zum\.com|naver\.com|news\.google\.com)$/;

const host = (url) => { try { return new URL(url).hostname.replace(/^(www|m|news|n)\./, ''); } catch { return ''; } };

// 도메인 → 매체명. 하위 도메인은 상위 도메인까지 거슬러 올라가며 찾는다
function lookup(domain) {
  const parts = domain.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const d = parts.slice(i).join('.');
    if (DOMAINS[d]) return DOMAINS[d];
  }
  return null;
}

// 반환: { name, known(매체로 볼 수 있음), major(목록에 있는 주요 매체), portal, foreign(정체 불명 해외·개인 도메인) }
export function normalizeOutlet(sourceText, sourceUrl) {
  const text = (sourceText || '').trim();
  const domain = host(sourceUrl) || (/^[\w.-]+\.[a-z]{2,}$/i.test(text) ? text.replace(/^(www|m|v|news|n)\./, '') : '');
  const portal = (domain + ' ' + text).match(/(daum.net|nate.com|msn.com|zum.com|naver.com)/);
  if (portal || PORTALS.test(domain)) return { name: PORTAL_NAMES[portal?.[1]] || text || domain, known: false, major: false, portal: true, foreign: false };
  if (NAMES[text]) return { name: NAMES[text], known: true, major: true, portal: false, foreign: false };
  const byDomain = domain && lookup(domain);
  if (byDomain) return { name: byDomain, known: true, major: true, portal: false, foreign: false };
  // 한글 매체명으로 온 경우는 국내 매체로 본다
  if (/[가-힣]/.test(text)) return { name: text, known: true, major: false, portal: false, foreign: false };
  // .kr 도메인은 국내 매체로 보되 이름을 모르는 경우
  if (/.kr$/.test(domain)) return { name: text || domain, known: false, major: false, portal: false, foreign: false };
  return { name: text || domain || '출처 미상', known: false, major: false, portal: false, foreign: true };
}

// 대표 출처로 앞세울 순서: 통신사, 지상파·보도채널, 전국 종합일간지, 경제지 순
const PRIORITY = ['연합뉴스', '뉴스1', '뉴시스', 'KBS', 'MBC', 'SBS', 'YTN', 'JTBC', '연합뉴스TV',
  '조선일보', '중앙일보', '동아일보', '한겨레', '경향신문', '한국일보', '서울신문', '국민일보', '세계일보', '문화일보',
  '매일경제', '한국경제', '서울경제', '머니투데이', '이데일리', '헤럴드경제', '아시아경제', '파이낸셜뉴스', '정책브리핑'];
export const outletRank = (name) => { const i = PRIORITY.indexOf(name); return i < 0 ? PRIORITY.length : i; };

// 매체 유형: 보도가 어디까지 퍼졌는지(전국 의제인지 지역 의제인지) 가늠하는 데 쓴다. 정치 성향 분류는 하지 않는다
const TYPES = {
  통신: ['연합뉴스', '뉴스1', '뉴시스'],
  방송: ['KBS', 'MBC', 'SBS', 'YTN', 'JTBC', 'MBN', '연합뉴스TV', 'TV조선', '채널A', 'OBS', 'EBS', 'CBS', 'TBS', 'KBC광주방송', 'BBC 코리아', 'VOA 한국어'],
  종합지: ['조선일보', '중앙일보', '동아일보', '한겨레', '경향신문', '한국일보', '서울신문', '국민일보', '세계일보', '문화일보', '내일신문', '아시아투데이', '노컷뉴스', '오마이뉴스', '프레시안', '데일리안', '시사저널', '시사IN', '미디어오늘', '쿠키뉴스'],
  경제지: ['매일경제', '한국경제', '서울경제', '머니투데이', '이데일리', '헤럴드경제', '아시아경제', '파이낸셜뉴스', '아주경제', '이투데이', '뉴스핌', '조선비즈', '서울경제TV', '아이뉴스24', '전자신문', '지디넷코리아', '디지털타임스', '블로터', '연합인포맥스', '서울파이낸스', '글로벌이코노믹', '비즈니스포스트', '이코노미스트'],
  지역지: ['부산일보', '국제신문', '매일신문', '경북매일', '영남일보', '강원일보', '강원도민일보', '경인일보', '경기일보', '중도일보', '전남일보', '광주매일신문', '전북일보', '경남신문', '경남도민일보', '제주일보', '대전일보', '충청투데이', '중부일보', '기호일보', '인천일보', '제민일보', '충청매일'],
  정부: ['정책브리핑'],
};
const TYPE_OF = new Map(Object.entries(TYPES).flatMap(([t, names]) => names.map((n) => [n, t])));
const REGIONAL_HINT = /일보$|신문$|뉴스$/;
export const outletType = (name) => TYPE_OF.get(name) || (/(경남|경북|전남|전북|충남|충북|충청|강원|제주|부산|대구|광주|대전|울산|인천|경기|호남|영남)/.test(name) && REGIONAL_HINT.test(name) ? '지역지' : '기타');
