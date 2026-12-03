// 입법·정책 모니터링: 국회·정부의 공식 공개 자료만 모은다 (인증키 불필요)
// - 국회 입법예고(pal.assembly.go.kr), 정부 입법예고(국민참여입법센터)
// - 국회 공식 RSS: 보도자료·주요정치일정·의사일정 공지·행사알림·의원실 행사
// - 공정거래위원회 보도자료 목록
// 각 출처의 목록 화면에 공개된 제목·일자·담당·원문 링크만 쓰고, 본문은 가져오지 않는다.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

async function fetchText(url, { cookie, ms = 12000 } = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9', ...(cookie ? { Cookie: cookie } : {}) }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return { text: await res.text(), setCookie: res.headers.getSetCookie?.() || [] };
}
const clean = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&amp;middot;|&middot;/g, '·').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// 국회 공식 RSS
const ASSEMBLY_RSS = {
  press: { code: 'C2', name: '국회 보도자료' },
  politics: { code: 'A3', name: '주요정치일정' },
  agenda: { code: 'A2', name: '의사일정 공지' },
  events: { code: 'C3', name: '행사알림' },
  offices: { code: 'B3', name: '의원실 행사' },
};
async function assemblyRss(code) {
  const { text } = await fetchText(`https://www.assembly.go.kr/portal/rss/rss/meopenRss.do?brd_sctn=${code}`);
  return [...text.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const g = (t) => clean((m[1].match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || '');
    const d = new Date(g('pubDate'));
    return { title: g('title').replace(/^\[보도자료\]\s*/, ''), link: g('link'), date: isNaN(d) ? '' : d.toISOString() };
  }).filter((x) => x.title);
}

// 국회 입법예고: 목록은 세션 쿠키가 있어야 내려온다 (첫 요청으로 쿠키를 받고 다시 요청)
async function assemblyPreNotice() {
  const url = 'https://pal.assembly.go.kr/napal/lgsltpa/lgsltpaOngoing/list.do';
  const first = await fetchText(url);
  const cookie = first.setCookie.map((c) => c.split(';')[0]).join('; ');
  const { text } = cookie ? await fetchText(url, { cookie }) : first;
  const body = text.split('<tbody')[1] || '';
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => {
    const r = m[1];
    const no = clean((r.match(/<td>(\d{7})<\/td>/) || [])[1] || '');
    const a = r.match(/href="(\/napal\/lgsltpa\/lgsltpaOngoing\/view\.do\?lgsltPaId=[^"]+)"[\s\S]*?class="board_subject">([\s\S]*?)<\/a>/);
    if (!a) return null;
    const full = clean(a[2]);
    const sp = full.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    const tds = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => clean(x[1]));
    return {
      no, title: sp ? sp[1] : full, sponsor: sp ? sp[2] : '', proposer: tds[2] || '', committee: clean((r.match(/class="board_text">([\s\S]*?)<\/td>/) || [])[1] || ''),
      link: `https://pal.assembly.go.kr${a[1]}`,
    };
  }).filter(Boolean);
}

// 정부 입법예고 (국민참여입법센터)
async function govPreNotice() {
  const { text } = await fetchText('https://opinion.lawmaking.go.kr/gcom/ogLmPp');
  const body = text.split('<tbody')[1] || text;
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => {
    const r = m[1];
    const a = r.match(/<a href="(\/gcom\/ogLmPp\/\d+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) return null;
    const cell = (th) => clean((r.match(new RegExp(`data-th="${th}[^"]*"[^>]*>([\\s\\S]*?)</td>`)) || [])[1] || '');
    const dept = cell('소관부처');
    const period = cell('입법의견 접수기간');
    const left = cell('입법의견 남은');
    const kindRaw = clean((r.match(/class="ogmark_\d+"[^>]*>([^<]+)</) || [])[1] || '');
    const kind = { 일부: '일부개정', 전부: '전부개정' }[kindRaw] || kindRaw;
    return {
      title: clean(a[2]).replace(/\s*입법예고$/, ''), link: `https://opinion.lawmaking.go.kr${a[1]}`,
      dept: dept.replace(/\(.*\)/, '').trim(), lawType: (dept.match(/\(([^)]+)\)/) || [])[1] || '', kind, period: period.replace(/\s+/g, ' '),
      daysLeft: Number((left.match(/\d+/) || [])[0] ?? NaN), opinions: Number(cell('의견수').replace(/[^\d]/g, '') || 0),
    };
  }).filter(Boolean);
}

// 공정거래위원회 보도자료: 제목에 과징금 금액이 있으면 함께 뽑는다
function parseWon(t) {
  const m = t.match(/과징금\s*(?:총\s*)?(?:약\s*)?([\d,.]+\s*조)?\s*([\d,.]+\s*억)?\s*([\d,.]+\s*만)?\s*원?/);
  if (!m || !(m[1] || m[2] || m[3])) return null;
  const n = (s) => Number((s || '').replace(/[^\d.]/g, '') || 0);
  return n(m[1]) * 1e12 + n(m[2]) * 1e8 + n(m[3]) * 1e4;
}
async function ftcPress() {
  const base = 'https://www.ftc.go.kr/www/';
  const { text } = await fetchText(`${base}selectBbsNttList.do?bordCd=3&key=12&searchCtgry=01,02&pageUnit=30`);
  return [...text.matchAll(/<a href="\.\/(selectBbsNttView\.do\?[^"]+)">\s*<span class="p-table__text">([\s\S]*?)<\/span>\s*<\/a>\s*<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td>(\d{4}-\d{2}-\d{2})<\/td>/g)].map((m) => {
    const title = clean(m[2]);
    return { title, link: base + m[1].replace(/&amp;/g, '&'), dept: clean(m[3]), date: m[4], penalty: parseWon(title) };
  });
}

// 기사 제목에서 직함과 함께 나온 인물 (예: "윤호중 행안장관", "주진우 의원")
// 사람에게만 쓰는 직함만 (시장·실장·원장처럼 다른 뜻이 많은 말은 제외)
const ROLE = '대통령|국무총리|총리|부총리|장관|차관|의원|원내대표|대표|최고위원|위원장|청장|대변인|수석대변인|수석|국회의장|의장|지사|교육감|후보자|비서실장|총재';
// 한국인 성씨 첫 글자 (흔한 성 위주). 이름 자리에 일반 명사가 걸리는 것을 줄인다
const SURNAME = new Set('김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예봉경사태피'.split(''));
const COMMON = new Set('부동산 정부안 개정안 기자단 여야정 당정 청년층 노동자 사업자 소상공 대기업 중기부 행안부 기재부 국토부 복지부 노동부 법무부 국방부 외교부 통일부 교육부 환경부 산업부 과기부 문체부 여가부 농림부 해수부 금융위 공정위 방통위 선관위 감사원 국정원 경찰청 검찰청 국세청 관세청 특검팀 민주당 국힘당 개혁당 진보당 조국당 정의당 지도부 원내대 수뇌부 대통령 전직 현직 백악관 이집트 국무부 상원의 하원의 연준의 유엔의 미국의 중국의 일본의 북한의 러시아 우크라 이스라 사우디 튀르키 이란의 영국의 독일의 프랑스'.split(' '));
const NOT_NAME = new Set('대통령 국회 정부 여당 야당 민주 국힘 국민 청와대 대구 서울 부산 행안 기재 국방 외교 통일 복지 노동 법무 국토 산업 환경 해수 중기 과기 문체 교육 여가 농림 금융 공정 경찰 검찰 중수 전 현 신임 초대 차기 前 現 위원 수석 부 대변'.split(' '));
export function extractPeople(stories) {
  // 이름 + (부처 약칭 등 0~5글자) + 직함. "윤호중 행정안전부 장관", "주진우 의원", "조정식 국회의장"
  const re = new RegExp(`(?:^|[^가-힣])([가-힣]{3})\\s?(?:[가-힣]{1,5}\\s?)?(${ROLE})(?![가-힣])`, 'g');
  const map = new Map();
  for (const s of stories) {
    const seen = new Set();
    // 대통령은 '李대통령', '이 대통령'처럼 약칭으로 쓰는 일이 많아 따로 맞춘다
    const title = s.title.replace(/李s?대통령|이s대통령/g, '이재명 대통령');
    for (const m of title.matchAll(re)) {
      const name = m[1];
      if (NOT_NAME.has(name) || COMMON.has(name) || !SURNAME.has(name[0])) continue;
      const key = `${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const e = map.get(key) || { name, roles: new Set(), stories: [], outlets: 0 };
      e.roles.add(m[2]);
      e.stories.push({ title: s.title, link: s.link, source: s.source, outlets: 1 + (s.related?.length || 0), publishedAt: s.publishedAt });
      e.outlets += 1 + (s.related?.length || 0);
      map.set(key, e);
    }
  }
  // 단신 한 건에만 걸린 이름은 오탐 가능성이 커서, 두 사안 이상이거나 두 곳 이상이 보도한 경우만
  return [...map.values()].filter((e) => e.stories.length >= 2 || e.outlets >= 2)
    .sort((a, b) => b.outlets - a.outlets).slice(0, 15)
    .map((e) => ({ name: e.name, roles: [...e.roles], stories: e.stories.slice(0, 8), storyCount: e.stories.length, outlets: e.outlets }));
}

export async function collectPolicy() {
  const jobs = {
    assemblyPre: assemblyPreNotice(),
    govPre: govPreNotice(),
    ftc: ftcPress(),
    ...Object.fromEntries(Object.entries(ASSEMBLY_RSS).map(([k, v]) => [k, assemblyRss(v.code)])),
  };
  const keys = Object.keys(jobs);
  const res = await Promise.allSettled(Object.values(jobs));
  const out = { fetchedAt: new Date().toISOString(), errors: [] };
  keys.forEach((k, i) => {
    if (res[i].status === 'fulfilled') out[k] = res[i].value;
    else { out[k] = []; out.errors.push(`policy:${k}`); }
  });
  out.sources = {
    assemblyPre: { name: '국회입법예고', url: 'https://pal.assembly.go.kr/napal/lgsltpa/lgsltpaOngoing/list.do' },
    govPre: { name: '국민참여입법센터 (부처)입법예고', url: 'https://opinion.lawmaking.go.kr/gcom/ogLmPp' },
    ftc: { name: '공정거래위원회 보도자료', url: 'https://www.ftc.go.kr/www/selectBbsNttList.do?bordCd=3&key=12' },
    rss: { name: '대한민국 국회 RSS', url: 'https://www.assembly.go.kr/portal/rss/rss/searchRss.do?menuNo=600251' },
  };
  return out;
}
