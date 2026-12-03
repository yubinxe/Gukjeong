// Global Power Atlas: 국가별 실시간 보도 (Media Attention) · 한국 관련 보도
// 정치 구조(정부·의회·선거)는 scripts/build-intel.mjs가 만든 공식·공개 자료 스냅샷(data/intel/world.json)을 쓴다.
// 여기서는 선택한 국가의 최근 보도만 수집한다. 보도량은 언론의 관심도이며 지지도·위험도가 아니다.

import { rss, dedupe, asForeign, majorOf, isJunk } from './global.mjs';
import { translateTitles } from './translate.mjs';
import { enrichPhotos } from './photos.mjs';
import { articleType } from './foreign.mjs';

const POL = '(government OR election OR parliament OR "prime minister" OR president OR minister OR coalition OR cabinet OR policy OR law OR vote)';
const PERIOD = { '1d': 1, '7d': 7, '30d': 30 };

const clean = (s) => String(s || '').replace(/["<>]/g, '').trim().slice(0, 80);

// 제목이 실제로 그 나라를 다루는지: 국명·국민형용사·수도 (매체 이름에 국명이 든 경우를 걸러 낸다)
export const ALIAS = {
  US: 'United States|U\\.S\\.|USA|America|American|Americans|Washington|White House|Trump|Congress', CN: 'China|Chinese|Beijing|Xi Jinping', JP: 'Japan|Japanese|Tokyo|Takaichi', KR: 'South Korea|Korean|Seoul', KP: 'North Korea|North Korean|Pyongyang|Kim Jong',
  RU: 'Russia|Russian|Moscow|Kremlin|Putin', UA: 'Ukraine|Ukrainian|Kyiv|Zelensky', GB: 'Britain|British|UK|U\\.K\\.|United Kingdom|London|Downing Street|England|Scotland|Wales', FR: 'France|French|Paris|Macron|Élysée|Elysee',
  DE: 'Germany|German|Berlin|Bundestag|Merz', IT: 'Italy|Italian|Rome|Meloni', ES: 'Spain|Spanish|Madrid|Sánchez|Sanchez', PL: 'Poland|Polish|Warsaw', NL: 'Netherlands|Dutch|Hague|Amsterdam', BE: 'Belgium|Belgian|Brussels',
  IL: 'Israel|Israeli|Jerusalem|Tel Aviv|Netanyahu|Knesset', PS: 'Palestin\\w*|Gaza|West Bank|Hamas', IR: 'Iran|Iranian|Tehran', SA: 'Saudi|Riyadh', TR: 'Turkey|Türkiye|Turkish|Ankara|Erdogan|Erdoğan', SY: 'Syria|Syrian|Damascus', LB: 'Lebanon|Lebanese|Beirut|Hezbollah', IQ: 'Iraq|Iraqi|Baghdad', EG: 'Egypt|Egyptian|Cairo',
  IN: 'India|Indian|New Delhi|Delhi|Modi', PK: 'Pakistan|Pakistani|Islamabad', BD: 'Bangladesh|Bangladeshi|Dhaka', TW: 'Taiwan|Taiwanese|Taipei', VN: 'Vietnam|Vietnamese|Hanoi', TH: 'Thailand|Thai|Bangkok', PH: 'Philippines|Philippine|Filipino|Manila', ID: 'Indonesia|Indonesian|Jakarta', MY: 'Malaysia|Malaysian|Kuala Lumpur', SG: 'Singapore|Singaporean', AU: 'Australia|Australian|Canberra', NZ: 'New Zealand|Wellington',
  CA: 'Canada|Canadian|Ottawa', MX: 'Mexico|Mexican', BR: 'Brazil|Brazilian|Brasília|Brasilia|Lula', AR: 'Argentina|Argentine|Buenos Aires|Milei', CL: 'Chile|Chilean|Santiago', CO: 'Colombia|Colombian|Bogotá|Bogota', VE: 'Venezuela|Venezuelan|Caracas', PE: 'Peru|Peruvian|Lima',
  ZA: 'South Africa|South African|Pretoria|Cape Town|ANC', NG: 'Nigeria|Nigerian|Abuja', KE: 'Kenya|Kenyan|Nairobi', ET: 'Ethiopia|Ethiopian|Addis Ababa', SE: 'Sweden|Swedish|Stockholm', NO: 'Norway|Norwegian|Oslo', DK: 'Denmark|Danish|Copenhagen', FI: 'Finland|Finnish|Helsinki',
  HU: 'Hungary|Hungarian|Budapest|Orbán|Orban', CZ: 'Czech|Prague', RO: 'Romania|Romanian|Bucharest', BG: 'Bulgaria|Bulgarian|Sofia', GR: 'Greece|Greek|Athens', PT: 'Portugal|Portuguese|Lisbon', AT: 'Austria|Austrian|Vienna', CH: 'Switzerland|Swiss|Bern', IE: 'Ireland|Irish|Dublin',
};
export function mentionRe(iso2, en) {
  const names = [ALIAS[iso2], en && en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')].filter(Boolean).join('|');
  return new RegExp(`(^|[^A-Za-z])(${names})([^A-Za-z]|$)`);
}

/** 국가 보도: 해외 주요 매체(정치·정책) + 한국 관련(해외·국내) */
export async function countryIntel({ iso2, en, ko, period = '7d' }) {
  const days = PERIOD[period] || 7;
  en = clean(en); ko = clean(ko);
  if (!/^[A-Z]{2}$/.test(iso2 || '') || !en) throw new Error('bad request');
  const qPol = `"${en}" ${POL} when:${days}d`;
  const qKoEn = `"${en}" ("South Korea" OR Seoul OR "Lee Jae-myung") when:${Math.max(days, 14)}d`;
  const qKo = ko ? `${ko} (외교 OR 통상 OR 관세 OR 정상회담 OR 협정 OR 수출 OR 대사 OR 장관) when:${Math.max(days, 14)}d` : '';
  const [pol, koEn, koKo] = await Promise.all([rss(qPol, 'en').catch(() => null), rss(qKoEn, 'en').catch(() => null), qKo ? rss(qKo, 'ko').catch(() => null) : null]);
  const cutoff = Date.now() - days * 86400000;
  const re = mentionRe(iso2, en);
  const pick = (list, n, majorOnly = true) => dedupe((list || []).filter((x) => (!majorOnly || majorOf(x.host)) && !isJunk(x.title) && re.test(x.title) && Date.parse(x.publishedAt) > cutoff - (majorOnly ? 0 : 7 * 86400000))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))).slice(0, n);
  const politics = pick(pol, 14).map(asForeign);
  const korea = pick(koEn, 6).map(asForeign);
  const seenKo = new Set();
  const domestic = (koKo || []).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .filter((x) => { const k = x.title.replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, 22); return k && !seenKo.has(k) && seenKo.add(k); }).slice(0, 8)
    .map((x) => ({ title: x.title, link: x.link, source: x.source, publishedAt: x.publishedAt }));
  const all = [...politics, ...korea];
  const [ko2] = await Promise.all([
    translateTitles(all.map((x) => x.title), { budgetMs: 7000 }).catch(() => new Map()),
    enrichPhotos(politics.slice(0, 4), { limit: 4, deadline: 5000 }).catch(() => 0),
  ]);
  for (const x of all) { x.titleKo = ko2.get(x.title) || null; x.type = articleType(x.title); delete x.summary; delete x.imageFrom; }
  // 보도 주목도: 이번 기간 주요 매체의 정치 기사 수와 매체 수 (중복 제거 후). 지지도·위험도와 무관
  const majorAll = dedupe((pol || []).filter((x) => majorOf(x.host) && re.test(x.title) && Date.parse(x.publishedAt) > cutoff));
  return {
    iso2, period, as_of: new Date().toISOString(),
    attention: { articles: majorAll.length, outlets: new Set(majorAll.map((x) => x.source)).size, capped: (pol || []).length >= 100 },
    politics, korea, domestic,
    source: { provider: 'Google 뉴스 RSS 검색(영어판·한국어판)', query: { politics: qPol, korea: qKoEn, domestic: qKo }, note: '검색 결과에서 해외 주요 매체 기사만 남기고 제목 80% 이상 같은 기사는 하나로 셌다. 기사 수는 검색 결과 상한(100건)의 영향을 받는다.' },
    failed: { politics: !pol, korea: !koEn, domestic: qKo ? !koKo : false },
  };
}
