// 국내외 보도 교차 대조: 같은 사건을 다룬 국내 사안과 해외 기사를 잇는다.
// 언어가 달라 글자 비교가 안 되므로, 제목에 나온 요소를 한·영 대응 사전으로 같은 꼬리표로 바꿔 비교한다.
// 판단은 '제목에 나온 요소'까지만 하고, 사실관계 충돌·진위는 자동 판정하지 않는다.
import { words, wdice } from './foreign.mjs';

// w: 구체성 가중치 (2 = 사건을 특정하는 요소, 1 = 넓은 주제)
export const TAGS = [
  // 포로: '유포로(유포+로)' 같은 낱말 안의 글자에 걸리지 않도록 앞뒤 맥락을 요구한다
  { id: 'ukraine-pow', label: '우크라이나·북한군 포로', ko: /(북한군|전쟁|북한)\s?포로|포로\s?(송환|교환|귀순|문제)|우크라.{0,20}포로|포로.{0,20}우크라/, en: /\bPOWs?\b|prisoners? of war|prisoner-of-war|captured North Korean (soldiers|troops)/i, w: 3 },
  { id: 'ukraine', label: '우크라이나', ko: /우크라/, en: /Ukrain/i, w: 1 },
  { id: 'nk-launch', label: '북한 미사일 발사', ko: /(북한|北|북).{0,15}(탄도)?미사일.{0,12}(발사|도발|쐈)|(탄도미사일|미사일).{0,6}(발사|도발)|합참.{0,25}(발사|미사일)/, en: /(North Korea|N\. ?Korea|Pyongyang).{0,40}(fires?|launch(es)?|test-fires?).{0,40}(missiles?|projectiles?)|ballistic missiles?/i, w: 3 },
  { id: 'trump-kim', label: '트럼프·김정은 회동', ko: /트럼프.{0,30}김정은|김정은.{0,30}트럼프|북미 정상/, en: /Trump.{0,50}Kim Jong|Kim Jong.{0,50}Trump/i, w: 3 },
  { id: 'arctic', label: '북극항로', ko: /북극/, en: /Arctic/i, w: 3 },
  { id: 'daegu-collapse', label: '대구 천장 붕괴', ko: /대구.{0,25}(붕괴|천장)|(붕괴|천장).{0,25}대구/, en: /Daegu|ceiling collapse/i, w: 3 },
  { id: 'russia-fuel', label: '대러 유류 수출 의혹', ko: /러시아.{0,12}(연료|유류|석유|경유)|(연료|유류|석유|경유).{0,12}러시아|대러/, en: /Russia.{0,30}(fuel|oil|diesel)|(fuel|oil|diesel).{0,30}Russia/i, w: 3 },
  // 금융권 해킹은 금융 맥락이 함께 있어야 한다 (일반 '해킹'은 넓은 주제로 따로 둔다)
  { id: 'bank-hack', label: '금융권 해킹·개인정보 유출', ko: /(금융|은행|카드|증권|보험|금융권).{0,15}(해킹|사이버|유출)|(해킹|유출).{0,15}(금융|은행|카드사|증권사)/, en: /(banks?|lenders?|financial|brokerage).{0,40}(hack|cyber|breach)|(hack|cyber|breach).{0,60}(banks?|lenders?|financial)/i, w: 3 },
  { id: 'hack', label: '해킹·사이버', ko: /해킹|사이버/, en: /hack|cyber/i, w: 1 },
  { id: 'ai', label: '인공지능', ko: /\bAI\b|인공지능/, en: /\bAI\b|artificial intelligence/i, w: 1 },
  { id: 'samsung-earn', label: '삼성전자 실적', ko: /삼성전자.{0,20}(실적|영업이?익|영업익|흑자)|(실적|영업익).{0,10}삼성/, en: /Samsung.{0,40}(profit|earnings|results|record)/i, w: 3 },
  { id: 'samsung', label: '삼성전자', ko: /삼성전자|삼성/, en: /Samsung/i, w: 1 },
  { id: 'hynix', label: 'SK하이닉스', ko: /하이닉스/, en: /SK Hynix/i, w: 2 },
  { id: 'chips', label: '반도체', ko: /반도체|HBM|메모리/, en: /chip|semiconductor|HBM|memory/i, w: 1 },
  { id: 'military-exempt', label: '체육 병역특례', ko: /병역|군 면제|군면제|병역특례/, en: /military (service|exemption)|conscription|draft exemption/i, w: 3 },
  { id: 'asian-games', label: '아시안게임', ko: /아시안게임|AG\b/, en: /Asian Games/i, w: 3 },
  { id: 'dmz-mine', label: '비무장지대 지뢰', ko: /지뢰|비무장지대|DMZ/, en: /\b(land)?mines?\b|\bDMZ\b|Demilitari[sz]ed/i, w: 3 },
  { id: 'hypersonic', label: '극초음속 무기', ko: /극초음속/, en: /hypersonic/i, w: 3 },
  { id: 'missile', label: '미사일', ko: /미사일|탄도/, en: /missile|ballistic/i, w: 1 },
  { id: 'nk', label: '북한', ko: /북한|北|김정은|평양|조선중앙/, en: /North Korea|N\. ?Korea|Pyongyang|Kim Jong/i, w: 1 },
  { id: 'nuclear', label: '핵', ko: /핵실험|핵무기|비핵화|핵\b|원전/, en: /nuclear/i, w: 1 },
  { id: 'tariff', label: '관세·대미 투자', ko: /관세|대미 ?투자|통상 협상|무역 협상/, en: /tariff|trade (deal|talks)|investment (pledge|package|fund)/i, w: 2 },
  { id: 'alaska-lng', label: '알래스카 LNG', ko: /알래스카/, en: /Alaska/i, w: 3 },
  { id: 'housing', label: '부동산·주택', ko: /부동산|집값|아파트|주택|전세|전셋값/, en: /housing|property|real estate|home prices|apartment/i, w: 2 },
  // 영어 won은 동사(이겼다)와 겹치므로 통화 맥락이 있을 때만
  { id: 'won', label: '환율·원화', ko: /환율|원화|원\/달러|원·달러/, en: /Korean won|\bwon\b.{0,25}(dollar|high|low|currency|weak|strong)|KRW|exchange rate|currency/i, w: 2 },
  { id: 'kr-stocks', label: '국내 증시', ko: /코스피|코스닥|국내 증시|한국 증시/, en: /Kospi|Kosdaq|Korean (chip |tech )?(stocks|shares|equities)|Seoul (stocks|shares)/i, w: 2 },
  { id: 'stock-drop', label: '주가 하락', ko: /하락|급락|약세|폭락|사이드카|매도세/, en: /\b(sink|sinks|fall|falls|drop|drops|slump|tumble|selloff|sell-off|struggl)/i, w: 1 },
  { id: 'kospi', label: '증시', ko: /증시|주가/, en: /stocks?|shares/i, w: 1 },
  { id: 'bok', label: '한국은행·금리', ko: /한국은행|한은|기준금리|금리/, en: /Bank of Korea|interest rate|rate (cut|hike)/i, w: 2 },
  { id: 'budget', label: '예산·재정', ko: /예산|재정|추경|세수/, en: /budget|fiscal|spending|stimulus/i, w: 1 },
  { id: 'exports', label: '수출', ko: /수출/, en: /exports?/i, w: 1 },
  { id: 'japan', label: '일본', ko: /일본|日|한일/, en: /Japan/i, w: 1 },
  { id: 'china', label: '중국', ko: /중국|中|한중|시진핑/, en: /China|Chinese|Xi Jinping/i, w: 1 },
  { id: 'us', label: '미국', ko: /미국|美|한미|트럼프|워싱턴/, en: /\bU\.?S\.?\b|United States|Washington|Trump/i, w: 1 },
  { id: 'president', label: '대통령', ko: /대통령|李|청와대/, en: /Lee Jae[- ]?myung|president/i, w: 1 },
  // trial은 '항로 시험(shipping trial)'과 겹치므로 재판 맥락이 있을 때만
  { id: 'court', label: '사법·재판', ko: /재판|법원|대법|선고|기소|검찰/, en: /court|verdict|prosecut|sentenc|indict|\b(on|stand|stands|criminal|murder|insurrection) trial/i, w: 1 },
  { id: 'election', label: '선거', ko: /선거|지방선거|여론조사/, en: /election|poll/i, w: 1 },
  { id: 'labor', label: '노동', ko: /노동|파업|노조|근로자/, en: /labou?r|strike|union|workers/i, w: 1 },
  { id: 'defense', label: '국방', ko: /국방|군\b|장병|한미연합|훈련/, en: /military|defen[cs]e|troops|drill/i, w: 1 },
];

export const tagsKo = (t) => TAGS.filter((x) => x.ko.test(t)).map((x) => x.id);
export const tagsEn = (t) => TAGS.filter((x) => x.en.test(t)).map((x) => x.id);
const W = Object.fromEntries(TAGS.map((t) => [t.id, t.w]));
export const tagLabel = Object.fromEntries(TAGS.map((t) => [t.id, t.label]));

// 공통 꼬리표 점수: 구체 요소 2개 이상, 또는 구체 1개 + 넓은 주제 1개 이상이면 같은 사안 후보
function score(a, b) {
  const shared = a.filter((x) => b.includes(x));
  const decisive = shared.filter((x) => W[x] >= 3).length;
  const strong = shared.filter((x) => W[x] >= 2).length;
  const weak = shared.length - strong;
  return { shared, ok: decisive >= 1 || strong >= 2 || (strong >= 1 && weak >= 1), value: decisive * 3 + (strong - decisive) * 2 + weak };
}

// 묶음의 꼬리표: 소속 기사 3분의 1 이상에 나온 것만 (한두 기사에만 나온 곁가지는 빼고)
function clusterTags(items, tagger) {
  const cnt = {};
  for (const x of items) for (const t of tagger(x.title)) cnt[t] = (cnt[t] || 0) + 1;
  const need = Math.max(1, Math.ceil(items.length / 3));
  return Object.keys(cnt).filter((t) => cnt[t] >= need);
}
const outletsOf = (s) => 1 + (s.related?.length || 0);
// 여러 소식을 모은 묶음 기사(주요뉴스·브리핑)는 대표로 덜 고른다
const ROUNDUP = /주요\s?뉴스|뉴스\s?브리핑|헤드라인|이 시각|간추린|모닝|오늘의 뉴스|\[종합\]|外\s*\[/;
const rank = (s, v) => v + Math.log2(outletsOf(s)) * 1.5 - (ROUNDUP.test(s.title) ? 4 : 0);

/**
 * stories: 국내 사안 전체, fclusters: 해외 묶음, official: 공식 발표(정책브리핑) 사안
 * 해외 묶음마다 가장 잘 맞는 국내 사안을 하나 고르고, 같은 국내 사안으로 모인 해외 묶음을 한 이슈로 합친다.
 */
export function crossReference(stories, fclusters, official = []) {
  const fTags = fclusters.map((c) => clusterTags(c.items, tagsEn));
  const sTags = stories.map((s) => tagsKo(s.title));
  const byStory = new Map(); // 국내 사안 번호 -> { cis, alt }
  fclusters.forEach((c, ci) => {
    const cands = stories.map((s, si) => ({ si, ...score(sTags[si], fTags[ci]) })).filter((x) => x.ok)
      .sort((a, b) => rank(stories[b.si], b.value) - rank(stories[a.si], a.value));
    if (!cands.length) return;
    const e = byStory.get(cands[0].si) || { cis: [], alt: new Set() };
    e.cis.push(ci);
    cands.slice(1, 4).filter((x) => x.value === cands[0].value).forEach((x) => e.alt.add(x.si));
    byStory.set(cands[0].si, e);
  });

  // 국내 사안 → 연결된 해외 묶음 (상세 서랍용). 대표로 뽑히지 않았어도 잘 맞으면 잇는다
  const links = new Map();
  stories.forEach((s, si) => {
    const cand = fclusters.map((c, ci) => ({ ci, ...score(sTags[si], fTags[ci]) })).filter((x) => x.ok).sort((a, b) => b.value - a.value);
    if (cand.length) links.set(s.link, cand.filter((x) => x.value >= cand[0].value - 1).slice(0, 3));
  });

  const both = [...byStory.entries()].map(([si, e]) => {
    const s = stories[si];
    const items = e.cis.flatMap((ci) => fclusters[ci].items);
    const koTags = clusterTags([s], tagsKo);
    const enTags = clusterTags(items, tagsEn);
    const off = official.filter((o) => o.link !== s.link && score(koTags, tagsKo(o.title)).ok);
    return {
      key: s.link, title: s.title, section: s.sectionName,
      domestic: { story: s.link, outlets: outletsOf(s), independent: s.independent ?? null, alt: [...e.alt].map((i) => stories[i].link) },
      foreign: items.map((x) => x.link),
      foreignOutlets: [...new Set(items.map((x) => x.outlet))],
      foreignCountries: [...new Set(items.map((x) => x.country))],
      foreignIndependent: Math.min(new Set(items.map((x) => x.outlet)).size, e.cis.reduce((a, ci) => a + fclusters[ci].independent, 0)),
      common: koTags.filter((t) => enTags.includes(t)).map((t) => tagLabel[t]),
      onlyDomestic: koTags.filter((t) => !enTags.includes(t)).map((t) => tagLabel[t]),
      onlyForeign: enTags.filter((t) => !koTags.includes(t)).map((t) => tagLabel[t]),
      official: off.slice(0, 3).map((o) => ({ title: o.title, link: o.link })),
    };
  }).sort((a, b) => (b.domestic.outlets + b.foreignOutlets.length * 3) - (a.domestic.outlets + a.foreignOutlets.length * 3));

  // 핵심 요소(가중치 3)가 같은 이슈끼리 합친다 (예: 같은 실적 발표를 다룬 국내 사안 둘)
  const decisiveOf = (b) => TAGS.filter((t) => t.w >= 3 && b.common.includes(t.label)).map((t) => t.id).sort().join('|');
  const mergedBoth = [];
  for (const b of both) {
    const k = decisiveOf(b);
    const host = k && mergedBoth.find((x) => decisiveOf(x) === k);
    if (!host) { mergedBoth.push(b); continue; }
    host.domestic.alt = [...new Set([...host.domestic.alt, b.domestic.story, ...b.domestic.alt])];
    host.foreign = [...new Set([...host.foreign, ...b.foreign])];
    host.foreignOutlets = [...new Set([...host.foreignOutlets, ...b.foreignOutlets])];
    host.foreignCountries = [...new Set([...host.foreignCountries, ...b.foreignCountries])];
    host.foreignIndependent = Math.min(host.foreignOutlets.length, host.foreignIndependent + b.foreignIndependent);
    host.onlyForeign = [...new Set([...host.onlyForeign, ...b.onlyForeign])].filter((t) => !host.common.includes(t));
  }
  both.splice(0, both.length, ...mergedBoth);

  const matched = new Set([...byStory.values()].flatMap((e) => e.cis));
  const foreignOnly = fclusters.map((c, ci) => ({ c, ci })).filter(({ c, ci }) => !matched.has(ci) && c.outlets.length >= 2)
    .map(({ c }) => ({ title: c.items[0].title, foreign: c.items.map((x) => x.link), foreignOutlets: c.outlets, foreignIndependent: c.independent, region: c.items[0].region }));
  const usedStories = new Set([...byStory.keys()].map((si) => stories[si].link));
  return { links, both, foreignOnly, usedStories };
}

export { words, wdice };
