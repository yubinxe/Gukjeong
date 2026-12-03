// 한국은행 읽기: BOK 이슈노트·경제전망·정책보고서·블로그를 공식 RSS로 받아
// 원문에 실린 요지(번호 문단)에서 각 문단 첫 문장만 그대로 발췌한다. 해설 문장을 지어내지 않는다.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const BOK = 'https://www.bok.or.kr/portal/bbs/';
const FEEDS = {
  notes: 'P0002353/news.rss?menuNo=200433', // BOK 이슈노트
  outlook: 'P0002359/news.rss?menuNo=200066', // 경제전망보고서
  policy: 'P0000559/news.rss?menuNo=200690', // 보도자료(통화정책): 통화신용정책보고서·금융안정 상황 등
  blog: 'B0000347/news.rss?menuNo=201106', // 한국은행 블로그(쉬운 해설)
};

const unescape = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const text = (html = '') => unescape(unescape(html))
  // 아래첨자로 붙인 보충 설명(예: 냉전기₍1947~90년₎)은 괄호로 살린다
  .replace(/<span[^>]*vertical-align:\s*sub[^>]*>([\s\S]*?)<\/span>/gi, (_, x) => (/^[\d~.,\s-]+$/.test(x) ? ` ${x}` : ` (${x})`))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&ldquo;|&rdquo;/g, '"').replace(/&lsquo;|&rsquo;/g, "'").replace(/&rarr;/g, '→').replace(/&middot;/g, '·')
  .replace(/&[a-z]+;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

async function feed(path) {
  const r = await fetch(BOK + path, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const xml = await r.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const g = (t) => (m[1].match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || '';
    const d = new Date(unescape(g('pubDate') || g('dc:date')).trim());
    const raw = unescape(unescape(g('description')));
    return {
      title: unescape(unescape(g('title'))).trim(), link: unescape(g('link')).trim(), date: isNaN(d) ? '' : d.toISOString(), body: text(g('description')),
      // 한국은행이 본문에 붙인 해설 영상(YouTube)과 그림(블로그 도표)
      video: (raw.match(/youtube\.com\/embed\/([\w-]{6,})/) || [])[1] || '',
      image: (raw.match(/src="(https:\/\/www\.bok\.or\.kr\/crosseditor\/attachs\/images\/[^"]+\.(?:png|jpe?g|gif))"/i) || [])[1] || '',
    };
  });
}

// 첫 문장: '~다.' 또는 물음표로 끝나는 첫 지점까지. 길면 원문 앞부분만 보이고 말줄임으로 표시
const firstSentence = (s) => {
  const m = s.match(/^[\s\S]*?(?:다\.|\?)(?=\s|$)/);
  const t = (m ? m[0] : s).replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
  return t.length > 170 ? `${t.slice(0, 168).trim()}…` : t;
};

// 요지 문단: "1. … 2. …" 번호로 시작하는 문단을 나눈다. 번호가 없으면 줄 단위
function points(body) {
  const parts = body.split(/(?:^|\n)\s*(\d{1,2})\.\s+/).slice(1);
  const out = [];
  for (let i = 0; i < parts.length; i += 2) out.push(parts[i + 1].replace(/\n+/g, ' ').trim());
  return out.length ? out : body.split('\n').map((x) => x.trim()).filter((x) => x.length > 20);
}

// 주제 분류: 제목·요지에 나온 말 기준
const TOPICS = [
  ['물가', /물가|인플레|CPI|근원/], ['금리·통화', /금리|통화정책|기준금리|유동성|통화량/], ['성장·경기', /성장|GDP|경기|생산성|잠재/],
  ['고용·노동', /고용|노동|일자리|실업|임금/], ['대외·환율', /경상수지|환율|수출|대외|교역|외환|달러/], ['금융안정', /가계부채|금융안정|부채|DSR|건전성|리스크/],
  ['부동산', /부동산|주택|집값|전세/], ['인구·사회', /인구|고령|저출산|가구/], ['디지털·신기술', /AI|인공지능|스테이블코인|디지털화폐|CBDC|토큰/],
  ['국제경제', /글로벌|미국|중국|지정학|IMF|세계/],
];
const topicsOf = (s) => TOPICS.filter(([, re]) => re.test(s)).map(([t]) => t).slice(0, 3);

// 용어 풀이 (이 지면 작성, 교과서적 정의). 원문에 나온 용어만 보여 준다
export const GLOSSARY = [
  ['경상수지', '한 나라가 외국과 상품·서비스를 사고팔고, 임금·이자·배당 등을 주고받은 결과의 합계. 흑자면 외국에서 번 돈이 쓴 돈보다 많다는 뜻.'],
  ['기준금리', '한국은행이 금융기관과 거래할 때 기준이 되는 정책금리. 시중 금리 전반에 영향을 준다.'],
  ['통화정책', '중앙은행이 금리와 돈의 양을 조절해 물가 안정과 금융 안정을 꾀하는 정책.'],
  ['인플레이션', '물가가 전반적·지속적으로 오르는 현상. 같은 돈으로 살 수 있는 것이 줄어든다.'],
  ['근원물가', '날씨·국제 유가 등으로 크게 출렁이는 농산물·석유류를 뺀 물가. 물가의 기조적 흐름을 볼 때 쓴다.'],
  ['잠재성장률', '물가를 자극하지 않으면서 노동·자본을 정상적으로 썼을 때 달성할 수 있는 성장률.'],
  ['GDP', '국내총생산. 일정 기간 한 나라 안에서 새로 만들어진 상품·서비스의 시장가치 합계.'],
  ['가계부채', '가계가 금융기관 등에 진 빚(주택담보대출·신용대출 등)과 카드 사용 등의 합계.'],
  ['DSR', '총부채원리금상환비율. 한 해 갚아야 할 모든 대출 원리금이 연소득에서 차지하는 비율.'],
  ['환율', '두 나라 돈의 교환 비율. 원/달러 환율이 오르면 원화 가치가 내려갔다는 뜻.'],
  ['순대외금융자산', '우리나라가 외국에 가진 금융자산에서 외국이 우리나라에 가진 금융자산을 뺀 값.'],
  ['스테이블코인', '달러 등 법정화폐나 자산에 가치를 연동해 가격 변동을 줄이도록 설계한 가상자산.'],
  ['CBDC', '중앙은행 디지털화폐. 중앙은행이 직접 발행하는 디지털 형태의 법정화폐.'],
  ['디지털화폐', '전자적 형태로만 존재하는 화폐. 중앙은행이 발행하면 CBDC라 부른다.'],
  ['NDF', '역외 차액결제선물환. 실제 통화를 주고받지 않고 약정 환율과 실제 환율의 차액만 정산하는 해외 파생거래.'],
  ['국채금리', '정부가 발행한 채권의 수익률. 시장 금리의 기준점 역할을 한다.'],
  ['유동성', '자산을 쉽게 현금으로 바꿀 수 있는 정도, 또는 시중에 풀린 돈의 양.'],
  ['금융안정', '금융기관과 금융시장이 충격에도 제 기능을 하며 돈이 원활하게 도는 상태.'],
  ['생산성', '투입한 노동·자본 대비 만들어 낸 산출의 크기.'],
  ['고용률', '15세 이상 인구 가운데 취업자 비율.'],
  ['실업률', '경제활동인구(일하거나 일자리를 찾는 사람) 가운데 실업자 비율.'],
  ['교역조건', '수출품 한 단위로 살 수 있는 수입품의 양. 좋아지면 같은 수출로 더 많이 수입할 수 있다.'],
  ['지정학적', '국가 간 갈등·분쟁 등 지리·정치적 요인. 경제에서는 공급망·무역에 주는 영향을 말할 때 쓴다.'],
  ['EBA', 'IMF가 각국의 적정 경상수지와 실질환율을 평가할 때 쓰는 대외균형평가 모형.'],
  ['IMF', '국제통화기금. 회원국의 국제수지·환율을 감시하고 위기 때 자금을 지원하는 국제기구.'],
  ['평균저축성향', '쓸 수 있는 소득 가운데 저축하는 비율.'],
  ['실물자산', '부동산·자동차처럼 형체가 있는 자산. 예금·주식 같은 금융자산과 구분한다.'],
  ['스프레드', '두 금리(또는 가격)의 차이. 위험이 클수록 회사채와 국채 금리 차가 벌어진다.'],
  ['재정정책', '정부가 세금과 지출을 조절해 경기와 분배에 영향을 주는 정책.'],
  ['공급망', '원자재 조달부터 생산·유통을 거쳐 소비자에게 이르는 연결 고리.'],
];
const termsIn = (s) => GLOSSARY.filter(([k]) => s.includes(k)).map(([k]) => k).slice(0, 6);

// 요지에 나온 '변화' 수치: "5.3%→6.6%"처럼 화살표로 적힌 비교만 뽑는다.
// 항목 이름을 지어 붙이지 않고, 그 수치가 나온 원문 구절(ctx)을 그대로 함께 남긴다
function facts(ps) {
  const out = [];
  const U = '%p|%|조\\s?원|억\\s?달러|억|만\\s?명|만|명|배';
  const re = new RegExp(`(-?\\d+(?:\\.\\d+)?)\\s*(${U})?\\s*→\\s*(-?\\d+(?:\\.\\d+)?)\\s*(${U})?(?![\\d.]|\\s*년)`, 'g');
  const yearish = (x) => Number.isInteger(x) && x >= 1900 && x <= 2100;
  for (const p of ps) {
    for (const m of p.matchAll(re)) {
      const from = Number(m[1]), to = Number(m[3]);
      const unit = (m[4] || m[2] || '').replace(/\s/g, '');
      if (yearish(from) || yearish(to) || !unit) continue; // 연도·단위 없는 숫자는 비교로 보지 않는다
      // 수치 앞의 같은 문장 구절: 직전 마침표·쉼표 뒤부터, 최대 48자
      const head = p.slice(0, m.index);
      const cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf('다.'), head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(')') - 1);
      let ctx = head.slice(cut >= 0 ? cut + 2 : 0).replace(/[\s(（]+$/, '').trim();
      if (ctx.length > 48) ctx = '…' + ctx.slice(-47);
      out.push({ from, to, unit, ctx });
      if (out.length >= 3) return out;
    }
  }
  return out;
}

const summarize = (it, n = 3) => {
  const ps = points(it.body);
  const no = (it.title.match(/\[(제?\d{4}-\d+호)\]/) || [])[1] || '';
  const all = `${it.title} ${it.body}`;
  return {
    no, title: it.title.replace(/^\[[^\]]+\]\s*/, ''), link: it.link, date: it.date,
    key: ps.slice(0, n).map(firstSentence), points: ps, topics: topicsOf(all), terms: termsIn(all),
    facts: facts(ps), video: it.video || '',
  };
};

export async function collectBok() {
  const keys = Object.keys(FEEDS);
  const res = await Promise.allSettled(keys.map((k) => feed(FEEDS[k])));
  const get = (k) => (res[keys.indexOf(k)].status === 'fulfilled' ? res[keys.indexOf(k)].value : []);
  const errors = keys.filter((k, i) => res[i].status === 'rejected').map((k) => `bok:${k}`);
  // 통화정책 보도자료는 본문 요지가 RSS에 없어 제목·링크만 쓴다
  const reports = get('policy').slice(0, 8).map((x) => ({ title: x.title.replace(/^[보도자료]s*/, ''), link: x.link, date: x.date }));
  return {
    fetchedAt: new Date().toISOString(),
    notes: get('notes').slice(0, 12).map((x) => summarize(x, 3)),
    outlook: get('outlook').slice(0, 1).map((x) => ({ title: x.title, link: x.link, date: x.date }))[0] || null,
    reports,
    blog: get('blog').slice(0, 8).map((x) => ({ title: x.title, link: x.link, date: x.date, image: x.image, lead: firstSentence(x.body.split('\n').find((l) => l.length > 30) || ''), topics: topicsOf(`${x.title} ${x.body}`) })),
    glossary: GLOSSARY,
    errors,
    source: { name: '한국은행', url: 'https://www.bok.or.kr/portal/bbs/P0002353/list.do?menuNo=200433' },
  };
}
