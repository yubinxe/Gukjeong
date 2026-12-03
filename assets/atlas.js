// 세계 권력 지형 (Global Power Atlas) — 해외 토픽 상단의 3D 지구본과 국가 정보 패널
// 자료: data/intel/world.json (Natural Earth · V-Dem RoW · Wikidata · IPU Parline 스냅샷), /api/intel (국가별 최근 보도)
// 원칙: 출처가 있는 사실만 칠한다. 자료가 없으면 '자료 없음'으로 두고, 보도량을 지지도·위험도로 바꾸지 않는다.

const LIB = 'https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl';
const V = '2-9';
const TODAY = new Date().toISOString().slice(0, 10);
const DAY = 86400000;

/* ── 레이어 정의: 색은 범례와 같은 값 하나만 쓴다 ── */
const NODATA = '#27323a';
const MODES = {
  regime: {
    name: '정치체제', short: '체제', time: true,
    legend: [['3', '#2f6f9f', '자유 민주주의'], ['2', '#7fb0cf', '선거 민주주의'], ['1', '#d9a76a', '선거 독재'], ['0', '#a9563c', '폐쇄적 독재'], ['x', NODATA, '분류 없음']],
    note: 'V-Dem 「Regimes of the World」 연 단위 전문가 분류. 이념이 아니라 선거·자유의 제도적 수준을 나눈 것입니다.',
  },
  parliament: {
    name: '의회 구성', short: '의회', time: false,
    legend: [['maj', '#5b8fb9', '최근 선거에서 단일 정당 과반'], ['split', '#c99c5c', '과반 정당 없음(다당 구성)'], ['nos', '#46525b', '정당별 의석 자료 없음'], ['x', NODATA, '의회 자료 없음']],
    note: 'IPU Parline의 하원(단원제는 그 원) 최근 선거 결과 기준. 이후 탈당·보궐로 바뀐 현재 의석과 다를 수 있습니다. 집권 여부와는 별개입니다.',
  },
  elections: {
    name: '선거 일정', short: '선거', time: false,
    legend: [['recent', '#7cc4d8', '최근 60일 내 실시'], ['soon', '#e8b75a', '90일 내 예정'], ['year', '#9c8250', '1년 내 예정'], ['later', '#3d4f5c', '1년 이후'], ['x', NODATA, '자료 없음']],
    note: '의회 선거 기준. 예정일은 IPU가 기록한 예상일로, 공식 확정일이 아닐 수 있습니다.',
  },
  attention: {
    name: '보도 집중', short: '보도', time: false,
    legend: [['0', NODATA, '언급 없음'], ['1', '#3e5a6e', '1~2건'], ['3', '#5684a3', '3~5건'], ['6', '#7fb3d5', '6~10건'], ['11', '#cfe6f5', '11건 이상']],
    note: '해외 주요 매체가 최근 2~4일 제목에서 그 나라를 언급한 기사 수(해외 토픽·세계가 본 한국 수집분). 언론의 관심도일 뿐 지지도·위험도가 아닙니다.',
  },
  korea: {
    name: '한국 관련 보도', short: '한국', time: false,
    legend: [['kr', '#e8c37a', '대한민국'], ['3', '#a9d0e2', '함께 언급 3건 이상'], ['2', '#6f98ae', '2건'], ['1', '#4b6878', '1건'], ['0', NODATA, '없음']],
    note: '해외 매체의 한국 관련 기사 제목에 함께 등장한 나라입니다. 선은 보도상 연결이며 정책 영향이나 인과관계를 확인한 것이 아닙니다.',
  },
};
const MODE_KEYS = Object.keys(MODES);
const REGIONS = [['all', '전체'], ['Asia', '아시아'], ['Europe', '유럽'], ['Americas', '아메리카'], ['Africa', '아프리카'], ['Oceania', '오세아니아']];
const REGIME_KO = ['폐쇄적 독재', '선거 독재', '선거 민주주의', '자유 민주주의'];
const STRUCT_KO = { lower_chamber: '하원', upper_chamber: '상원', unicameral: '단원제' };
const ELECTORAL_KO = { plurality_majority: '다수대표제', proportional_representation: '비례대표제', proportional: '비례대표제', mixed: '혼합형', mixed_system: '혼합형', other: '기타' };
const TIMING_KO = { early_election: '조기 선거', normal_election: '정기 선거', upon_normal_expiry: '임기 만료 선거', postponed_election: '연기된 선거', delayed_election: '연기된 선거' };

// 제목의 나라 언급 (서버 lib/intel.mjs의 ALIAS와 같은 규칙)
const ALIAS = {
  US: 'United States|U\\.S\\.|USA|America|American|Americans|Washington|White House|Trump|Congress', CN: 'China|Chinese|Beijing|Xi Jinping', JP: 'Japan|Japanese|Tokyo|Takaichi', KR: 'South Korea|S\\. Korea|Korean|Seoul', KP: 'North Korea|N\\. Korea|North Korean|Pyongyang|Kim Jong',
  RU: 'Russia|Russian|Moscow|Kremlin|Putin', UA: 'Ukraine|Ukrainian|Kyiv|Zelensky', GB: 'Britain|British|UK|U\\.K\\.|United Kingdom|London|Downing Street|England|Scotland|Wales', FR: 'France|French|Paris|Macron|Élysée|Elysee',
  DE: 'Germany|German|Berlin|Bundestag|Merz', IT: 'Italy|Italian|Rome|Meloni', ES: 'Spain|Spanish|Madrid', PL: 'Poland|Polish|Warsaw', NL: 'Netherlands|Dutch|Hague|Amsterdam', BE: 'Belgium|Belgian|Brussels',
  IL: 'Israel|Israeli|Jerusalem|Tel Aviv|Netanyahu|Knesset', PS: 'Palestin\\w*|Gaza|West Bank|Hamas', IR: 'Iran|Iranian|Tehran', SA: 'Saudi|Riyadh', TR: 'Turkey|Türkiye|Turkish|Ankara|Erdogan|Erdoğan', SY: 'Syria|Syrian|Damascus', LB: 'Lebanon|Lebanese|Beirut|Hezbollah', IQ: 'Iraq|Iraqi|Baghdad', EG: 'Egypt|Egyptian|Cairo',
  IN: 'India|Indian|New Delhi|Delhi|Modi', PK: 'Pakistan|Pakistani|Islamabad', BD: 'Bangladesh|Bangladeshi|Dhaka', TW: 'Taiwan|Taiwanese|Taipei', VN: 'Vietnam|Vietnamese|Hanoi', TH: 'Thailand|Thai|Bangkok', PH: 'Philippines|Philippine|Filipino|Manila', ID: 'Indonesia|Indonesian|Jakarta', MY: 'Malaysia|Malaysian|Kuala Lumpur', AU: 'Australia|Australian|Canberra', NZ: 'New Zealand|Wellington',
  CA: 'Canada|Canadian|Ottawa', MX: 'Mexico|Mexican', BR: 'Brazil|Brazilian|Lula', AR: 'Argentina|Argentine|Buenos Aires|Milei', CL: 'Chile|Chilean', CO: 'Colombia|Colombian|Bogotá|Bogota', VE: 'Venezuela|Venezuelan|Caracas', PE: 'Peru|Peruvian',
  ZA: 'South Africa|South African|Pretoria|Cape Town|ANC', NG: 'Nigeria|Nigerian|Abuja', KE: 'Kenya|Kenyan|Nairobi', ET: 'Ethiopia|Ethiopian|Addis Ababa', SE: 'Sweden|Swedish|Stockholm', NO: 'Norway|Norwegian|Oslo', DK: 'Denmark|Danish|Copenhagen|Greenland', FI: 'Finland|Finnish|Helsinki',
  HU: 'Hungary|Hungarian|Budapest|Orbán|Orban', CZ: 'Czech|Prague', RO: 'Romania|Romanian|Bucharest', BG: 'Bulgaria|Bulgarian|Sofia', GR: 'Greece|Greek|Athens', PT: 'Portugal|Portuguese|Lisbon', AT: 'Austria|Austrian|Vienna', CH: 'Switzerland|Swiss', IE: 'Ireland|Irish|Dublin', AF: 'Afghanistan|Afghan|Kabul|Taliban', MM: 'Myanmar|Burma|Burmese', QA: 'Qatar|Qatari|Doha', AE: 'UAE|Emirati|Abu Dhabi|Dubai', YE: 'Yemen|Yemeni|Houthi', SD: 'Sudan|Sudanese|Khartoum', CU: 'Cuba|Cuban|Havana',
};

let ml, map, W, G, ctx;
const S = { mode: 'regime', region: 'all', sel: null, year: null, cmp: [], proj: 'globe', rotate: false, period: '7d', arc: null };
const $a = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const kdate = (iso) => (iso ? `${+iso.slice(0, 4)}.${+iso.slice(5, 7)}.${+iso.slice(8, 10)}` : '');
const daysFrom = (iso) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / DAY);
const wdUrl = (q) => `https://www.wikidata.org/wiki/${q}`;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const compact = () => matchMedia('(max-width: 760px)').matches;

/* ── 자료 해석 ── */
const C = (iso) => W?.countries?.[iso];
function regimeAt(c, year) {
  const s = c?.regime?.series; if (!s?.length) return null;
  const y = year ?? c.regime.last;
  let v = null; for (const [yy, vv] of s) { if (yy <= y) v = vv; else break; }
  return v;
}
// 특정 날짜에 재임 중인 사람 (위키데이터에 시작일이 있는 기록만). 종료일 없는 기록이 여럿이면 가장 최근 시작을 앞에 둔다
function officeAt(list, date = TODAY) {
  const on = (list || []).filter((x) => x.from && x.from <= date && (!x.to || x.to > date)).sort((a, b) => b.from.localeCompare(a.from));
  return { now: on[0] || null, also: on.slice(1) };
}
const lower = (c) => c?.parliament?.find((p) => p.struct !== 'upper_chamber') || c?.parliament?.[0] || null;
function parlClass(c) {
  const ch = lower(c); if (!ch) return 'x';
  const le = ch.lastElection; if (!le?.seats?.length) return 'nos';
  const cap = ch.statutory || le.seatsSum;
  return le.seats[0].seats * 2 > cap ? 'maj' : 'split';
}
function electionInfo(c) {
  let recent = null, next = null;
  for (const ch of c?.parliament || []) {
    const le = ch.lastElection; if (!le) continue;
    if (le.from && daysFrom(le.from) >= -60 && daysFrom(le.from) <= 0 && (!recent || le.from > recent.date)) recent = { date: le.from, ch };
    if (le.nextExpected && daysFrom(le.nextExpected) > 0 && (!next || le.nextExpected < next.date)) next = { date: le.nextExpected, ch };
  }
  return { recent, next };
}
function elecClass(c) {
  const { recent, next } = electionInfo(c);
  if (recent) return 'recent';
  if (!next) return 'x';
  const d = daysFrom(next.date);
  return d <= 90 ? 'soon' : d <= 365 ? 'year' : 'later';
}
// 보도 언급: 해외 토픽 + 세계가 본 한국 수집분
let mentionCache = null;
function mentions() {
  if (mentionCache) return mentionCache;
  const g = ctx.getGlobal?.(); const w = ctx.getWorld?.();
  const items = [...(g?.topics || []).flatMap((t) => t.clusters.flatMap((cl) => cl.items)), ...(w?.items || []).map((x) => ({ ...x, korea: true }))];
  const res = {}; const korea = {};
  const seen = new Set();
  const rx = {};
  for (const iso of Object.keys(W.countries)) rx[iso] = new RegExp(`(^|[^A-Za-z])(${[ALIAS[iso], W.countries[iso].en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')].filter(Boolean).join('|')})([^A-Za-z]|$)`);
  for (const it of items) {
    const key = it.link || it.title; if (seen.has(key)) continue; seen.add(key);
    for (const [iso, re] of Object.entries(rx)) {
      if (!re.test(it.title)) continue;
      (res[iso] ||= []).push(it);
      if (it.korea && iso !== 'KR') (korea[iso] ||= []).push(it);
    }
  }
  mentionCache = { res, korea, total: seen.size, hasGlobal: !!g, hasWorld: !!w };
  return mentionCache;
}
function binAttention(n) { return n >= 11 ? '11' : n >= 6 ? '6' : n >= 3 ? '3' : n >= 1 ? '1' : '0'; }
function classOf(iso, mode = S.mode) {
  const c = C(iso);
  if (mode === 'regime') { const v = regimeAt(c, S.year); return v == null ? 'x' : String(v); }
  if (mode === 'parliament') return parlClass(c);
  if (mode === 'elections') return elecClass(c);
  if (mode === 'attention') return binAttention(mentions().res[iso]?.length || 0);
  if (mode === 'korea') { if (iso === 'KR') return 'kr'; const n = mentions().korea[iso]?.length || 0; return n >= 3 ? '3' : String(n); }
  return 'x';
}
const colorOf = (mode, k) => (MODES[mode].legend.find((l) => l[0] === k) || [0, NODATA])[1];

/* ── 지도 ── */
function loadLib() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (!document.querySelector(`link[href="${LIB}.css"]`)) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${LIB}.css` }));
  return new Promise((ok, no) => {
    const s = Object.assign(document.createElement('script'), { src: `${LIB}.js`, async: true, crossOrigin: 'anonymous' });
    s.onload = () => ok(window.maplibregl); s.onerror = () => no(new Error('지도 라이브러리를 불러오지 못했습니다'));
    document.head.append(s);
  });
}
const webgl = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };

function graticule() {
  const f = [];
  for (let lon = -180; lon < 180; lon += 30) f.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: Array.from({ length: 37 }, (_, i) => [lon, -90 + i * 5]) } });
  for (let lat = -60; lat <= 60; lat += 30) f.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]) } });
  return { type: 'FeatureCollection', features: f };
}
// 대권(최단) 경로: 지구본 위에서 실제 지리 경로를 따라 그린다
function greatCircle([lon1, lat1], [lon2, lat2], n = 64) {
  const r = Math.PI / 180, d2r = (x) => x * r;
  const [φ1, λ1, φ2, λ2] = [d2r(lat1), d2r(lon1), d2r(lat2), d2r(lon2)];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (!d) return [[lon1, lat1], [lon2, lat2]];
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2), y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2), z = A * Math.sin(φ1) + B * Math.sin(φ2);
    pts.push([Math.atan2(y, x) / r, Math.atan2(z, Math.sqrt(x * x + y * y)) / r]);
  }
  for (let i = 1; i < pts.length; i++) { while (pts[i][0] - pts[i - 1][0] > 180) pts[i][0] -= 360; while (pts[i][0] - pts[i - 1][0] < -180) pts[i][0] += 360; }
  return pts;
}
function arcsGeo() {
  if (S.mode !== 'korea' || !C('KR')) return { type: 'FeatureCollection', features: [] };
  const kr = C('KR').center;
  return { type: 'FeatureCollection', features: Object.entries(mentions().korea).filter(([iso]) => C(iso)).map(([iso, l]) => ({ type: 'Feature', properties: { iso, n: l.length }, geometry: { type: 'LineString', coordinates: greatCircle(kr, C(iso).center) } })) };
}
function pointsGeo() {
  if (S.mode !== 'attention') return { type: 'FeatureCollection', features: [] };
  return { type: 'FeatureCollection', features: Object.entries(mentions().res).filter(([iso]) => C(iso)).map(([iso, l]) => ({ type: 'Feature', properties: { iso, n: l.length }, geometry: { type: 'Point', coordinates: C(iso).center } })) };
}

function fillExpr() {
  const pairs = [];
  for (const f of G.features) pairs.push(f.properties.iso2, colorOf(S.mode, classOf(f.properties.iso2)));
  return ['match', ['get', 'iso2'], ...pairs, NODATA];
}
function opacityExpr() {
  const inRegion = S.region === 'all' ? true : ['match', ['get', 'iso2'], G.features.filter((f) => C(f.properties.iso2)?.region === S.region).map((f) => f.properties.iso2), true, false];
  return ['case', ['==', ['get', 'iso2'], S.sel || ''], 1, ['boolean', ['feature-state', 'hover'], false], 0.98, ['==', inRegion, true], 0.88, 0.2];
}
function paint() {
  if (!map?.getLayer('c-fill')) return;
  mentionCache = null;
  map.setPaintProperty('c-fill', 'fill-color', fillExpr());
  map.setPaintProperty('c-fill', 'fill-opacity', opacityExpr());
  map.setFilter('c-sel', ['==', ['get', 'iso2'], S.sel || '']);
  map.getSource('arcs').setData(arcsGeo());
  map.getSource('pts').setData(pointsGeo());
  for (const cid of S.cmp) if (!C(cid)) S.cmp = S.cmp.filter((x) => x !== cid);
  map.setFilter('c-cmp', ['in', ['get', 'iso2'], ['literal', S.cmp]]);
}

async function initMap() {
  ml = await loadLib();
  const mob = compact();
  map = new ml.Map({
    container: 'atMap',
    style: {
      version: 8,
      projection: { type: S.proj },
      sky: { 'sky-color': '#0b141b', 'horizon-color': '#1b2d3a', 'fog-color': '#0b141b', 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.85, 4, 0.5, 7, 0] },
      sources: {
        countries: { type: 'geojson', data: G, promoteId: 'iso2' },
        grat: { type: 'geojson', data: graticule() },
        arcs: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        pts: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0d1820' } },
        { id: 'grat', type: 'line', source: 'grat', paint: { 'line-color': '#24394a', 'line-width': 0.5, 'line-opacity': 0.7 } },
        { id: 'c-fill', type: 'fill', source: 'countries', paint: { 'fill-color': NODATA, 'fill-opacity': 0.88 } },
        { id: 'c-line', type: 'line', source: 'countries', paint: { 'line-color': '#0d1820', 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 4, 1.1] } },
        { id: 'c-cmp', type: 'line', source: 'countries', filter: ['in', ['get', 'iso2'], ['literal', []]], paint: { 'line-color': '#9fd0e6', 'line-width': 1.6, 'line-dasharray': [2, 1.5] } },
        { id: 'c-sel', type: 'line', source: 'countries', filter: ['==', ['get', 'iso2'], ''], paint: { 'line-color': '#f2d48a', 'line-width': 2.2 } },
        { id: 'arcs', type: 'line', source: 'arcs', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#e8c37a', 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['get', 'n'], 1, 1, 6, 3.2] } },
        { id: 'pts', type: 'circle', source: 'pts', paint: { 'circle-color': '#cfe6f5', 'circle-opacity': 0.22, 'circle-stroke-color': '#cfe6f5', 'circle-stroke-width': 1, 'circle-stroke-opacity': 0.8, 'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 1, 4, 20, 16], 'circle-pitch-alignment': 'map' } },
      ],
    },
    center: S.sel && C(S.sel) ? C(S.sel).center : [127, 30], zoom: mob ? 0.9 : 1.7,
    attributionControl: false, cooperativeGestures: mob, dragRotate: false, pitchWithRotate: false, maxZoom: 6, renderWorldCopies: false,
  });
  window.__atlasMap = map; // 점검용(E2E 테스트에서 상태 확인)
  map.touchZoomRotate.disableRotation();
  map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new ml.AttributionControl({ compact: true, customAttribution: '국경 Natural Earth · 체제 V-Dem · 의회 IPU · 인물 Wikidata' }), 'bottom-right');
  await new Promise((ok) => map.on('load', ok));
  paint();
  // 레이아웃이 자리 잡은 뒤 크기를 다시 맞춘다 (보기 전환·패널 변화로 무대 크기가 바뀌는 경우)
  new ResizeObserver(() => { map.resize(); map.triggerRepaint(); }).observe(document.querySelector('.at-stage'));
  requestAnimationFrame(() => { map.resize(); map.triggerRepaint(); });
  let hover = null;
  const tip = $a('atTip');
  map.on('mousemove', 'c-fill', (e) => {
    const f = e.features[0]; if (!f) return;
    if (hover !== f.id) { if (hover) map.setFeatureState({ source: 'countries', id: hover }, { hover: false }); hover = f.id; map.setFeatureState({ source: 'countries', id: hover }, { hover: true }); }
    map.getCanvas().style.cursor = 'pointer';
    const c = C(f.id); const lg = MODES[S.mode].legend.find((l) => l[0] === classOf(f.id));
    tip.innerHTML = `<b>${esc(c?.name || f.properties.name)}</b><span><i style="background:${lg?.[1] || NODATA}"></i>${esc(tipValue(f.id) || lg?.[2] || '')}</span>`;
    tip.hidden = false;
    const r = $a('atMap').getBoundingClientRect();
    tip.style.transform = `translate(${Math.min(e.point.x + 14, r.width - 230)}px, ${Math.max(e.point.y - 46, 4)}px)`;
  });
  map.on('mouseleave', 'c-fill', () => { if (hover) map.setFeatureState({ source: 'countries', id: hover }, { hover: false }); hover = null; tip.hidden = true; map.getCanvas().style.cursor = ''; });
  map.on('click', 'arcs', (e) => { const iso = e.features[0]?.properties.iso; if (iso) { e.preventDefault(); S.arc = iso; select(iso, { from: 'arc' }); } });
  map.on('click', 'c-fill', (e) => { if (e.defaultPrevented) return; const id = e.features[0]?.id; if (id && C(id)) select(id); });
  map.on('mouseenter', 'arcs', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('dragstart', () => setRotate(false));
  if (S.sel) fly(S.sel, false);
}
function tipValue(iso) {
  const c = C(iso);
  if (S.mode === 'regime') { const v = regimeAt(c, S.year); return v == null ? '분류 없음' : `${REGIME_KO[v]} (${Math.min(S.year ?? c.regime.last, c.regime.last)})`; }
  if (S.mode === 'parliament') { const ch = lower(c); const le = ch?.lastElection; if (!le?.seats?.length) return ch ? '정당별 의석 자료 없음' : '의회 자료 없음'; const p = le.seats[0]; return `${p.name} ${p.seats}/${ch.statutory || le.seatsSum}석`; }
  if (S.mode === 'elections') { const { recent, next } = electionInfo(c); return recent ? `${kdate(recent.date)} 실시` : next ? `${kdate(next.date)} 예정(예상)` : '자료 없음'; }
  if (S.mode === 'attention') return `언급 기사 ${mentions().res[iso]?.length || 0}건`;
  if (S.mode === 'korea') return iso === 'KR' ? '대한민국' : `한국 관련 기사 ${mentions().korea[iso]?.length || 0}건에 함께 언급`;
  return '';
}
function bboxOf(iso) {
  const f = G.features.find((x) => x.properties.iso2 === iso); if (!f) return null;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const c = C(iso).center;
  // 대표점이 들어 있는 덩어리(본토)를 기준으로 맞춘다 (해외 영토 때문에 지구 반대편까지 넓어지지 않게)
  let best = null, bestA = -1;
  for (const p of polys) {
    const xs = p[0].map((q) => q[0]), ys = p[0].map((q) => q[1]);
    const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const contains = c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3];
    const a = (b[2] - b[0]) * (b[3] - b[1]) + (contains ? 1e6 : 0);
    if (a > bestA) { bestA = a; best = b; }
  }
  return best;
}
function fly(iso, animate = true) {
  if (!map || !C(iso)) return;
  const b = bboxOf(iso); const c = C(iso).center;
  const span = b ? Math.max(b[2] - b[0], (b[3] - b[1]) * 1.4, 4) : 20;
  const zoom = Math.max(1.2, Math.min(3.9, Math.log2(360 / span) - (compact() ? 1 : 0.6)));
  const opts = { center: c, zoom, padding: compact() ? { top: 0, bottom: 0, left: 0, right: 0 } : { top: 20, bottom: 20, left: 20, right: 20 } };
  if (!animate || reduced()) map.jumpTo(opts); else map.flyTo({ ...opts, speed: 0.9, curve: 1.4, essential: false });
}
let rotRaf = 0;
function setRotate(on) {
  S.rotate = on && !reduced();
  const b = $a('atRotate'); if (b) b.setAttribute('aria-pressed', S.rotate);
  cancelAnimationFrame(rotRaf);
  if (!S.rotate || !map) return;
  const step = () => { if (!S.rotate) return; const c = map.getCenter(); map.jumpTo({ center: [c.lng + 0.06, c.lat] }); rotRaf = requestAnimationFrame(step); };
  rotRaf = requestAnimationFrame(step);
}

/* ── 화면 조각 ── */
const legendHtml = () => {
  const m = MODES[S.mode];
  const counts = {}; for (const f of G.features) { const k = classOf(f.properties.iso2); counts[k] = (counts[k] || 0) + 1; }
  return `<p class="at-lg-h">${esc(m.name)}${m.time && S.year ? ` · ${S.year}년` : m.time ? ` · 최신(${W.meta.regimeYear})` : ' · 현재'}</p>
    <ul>${m.legend.map(([k, col, label]) => `<li><i style="background:${col}"></i>${esc(label)}<small>${counts[k] || 0}</small></li>`).join('')}</ul>`;
};
function freshness() {
  const src = Object.values(W.meta.sources);
  const bad = src.filter((s) => s.freshness_status !== 'ok');
  return `<span class="at-fresh${bad.length ? ' warn' : ''}" title="${esc(src.map((s) => `${s.provider}: ${s.freshness_status}`).join('\n'))}">${bad.length ? `자료 ${bad.length}종 지연·실패` : `자료 ${src.length}종 정상`}</span>`;
}
function partiesBar(le, cap) {
  const top = le.seats.slice(0, 7); const rest = le.seats.slice(7).reduce((n, p) => n + p.seats, 0);
  const total = cap || le.seatsSum;
  const PAL = ['#5b8fb9', '#c99c5c', '#8fb39a', '#b77d8f', '#9a90c6', '#c7c27a', '#6fb0b5'];
  const segs = top.map((p, i) => ({ ...p, col: PAL[i] })); if (rest) segs.push({ name: '기타 정당', seats: rest, col: '#56636c' });
  const un = le.unassigned || 0;
  return `<div class="pb" role="img" aria-label="${esc(segs.map((p) => `${p.name} ${p.seats}석`).join(', '))}${un ? `, 미배분·공석 ${un}석` : ''}">
      ${segs.map((p) => `<i style="flex:${p.seats};background:${p.col}" title="${esc(p.name)} ${p.seats}석"></i>`).join('')}${un ? `<i class="pb-un" style="flex:${un}" title="미배분·공석 ${un}석"></i>` : ''}
      <span class="pb-half" style="left:50%" aria-hidden="true"></span></div>
    <ol class="pb-l">${segs.map((p) => `<li><i style="background:${p.col}"></i><span>${esc(p.name)}</span><b>${p.seats}</b><small>${total ? ((p.seats / total) * 100).toFixed(1) : '-'}%</small></li>`).join('')}
      ${un ? `<li><i class="pb-un"></i><span>미배분·공석·기타</span><b>${un}</b><small>${((un / total) * 100).toFixed(1)}%</small></li>` : ''}</ol>`;
}
function regimeStrip(c) {
  const s = c.regime?.series; if (!s?.length) return '';
  const from = 1946, to = c.regime.last;
  const cells = []; for (let y = from; y <= to; y++) cells.push(regimeAt(c, y));
  return `<div class="rs" role="img" aria-label="${from}~${to}년 정치체제 변화">${cells.map((v, i) => `<i style="background:${v == null ? NODATA : colorOf('regime', String(v))}" title="${from + i}년 ${v == null ? '분류 없음' : REGIME_KO[v]}"></i>`).join('')}</div>
    <p class="rs-ax"><span>${from}</span><span>${Math.round((from + to) / 2)}</span><span>${to}</span></p>${c.regime.note ? `<p class="ip-note">${esc(c.regime.note)}</p>` : ''}`;
}
function personLine(role, o, date) {
  if (!o.now) return `<div class="ip-p"><dt>${role}</dt><dd class="muted">${date < '1990' ? '1990년 이전 퇴임자는 수집 범위 밖입니다' : `위키데이터에 ${date === TODAY ? '현재' : '해당 시점'} 재임 기록 없음`}</dd></div>`;
  const x = o.now;
  return `<div class="ip-p"><dt>${role}</dt><dd><a href="${wdUrl(x.qid)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.name)}</b></a>
    <span class="ip-sub">${x.from ? `${kdate(x.from)} 취임` : ''}${x.to ? ` · ${kdate(x.to)} 퇴임` : ''}${x.parties.length ? ` · ${x.parties.map((p) => `<a href="${wdUrl(p.qid)}" target="_blank" rel="noopener noreferrer">${esc(p.name)}</a>`).join(', ')}` : ' · 소속 정당 기록 없음'}</span>
    ${o.also.length ? `<span class="ip-flag">종료일이 없는 다른 재임 기록 ${o.also.length}건(${o.also.map((a) => esc(a.name)).join(', ')}) — 위키데이터 확인 필요</span>` : ''}</dd></div>`;
}
function chamberHtml(ch) {
  const le = ch.lastElection;
  const cap = ch.statutory || le?.seatsAtStake;
  const head = `<header class="ch-h"><b>${esc(ch.name || '')}</b><span>${STRUCT_KO[ch.struct] || ''}${cap ? ` · 정원 ${cap}석` : ''}${ELECTORAL_KO[ch.electoral] ? ` · ${ELECTORAL_KO[ch.electoral]}` : ''}${ch.term ? ` · 임기 ${ch.term}년` : ''}</span></header>`;
  if (!le) return `<section class="ch">${head}<p class="muted">IPU에 선거 기록이 없습니다.</p></section>`;
  const largest = le.seats?.[0];
  const majority = largest && cap ? largest.seats * 2 > cap : null;
  return `<section class="ch">${head}
    <p class="ch-e">최근 선거 <b>${kdate(le.from)}</b>${le.to && le.to !== le.from ? `~${kdate(le.to)}` : ''}${TIMING_KO[le.timing] ? ` · ${TIMING_KO[le.timing]}` : ''}${le.nextExpected ? ` · 다음 선거 <b>${kdate(le.nextExpected)}</b> <small>(IPU 예상일)</small>` : ''}</p>
    ${le.seatsFrom ? `<p class="ip-flag">${kdate(le.from)} 선거의 정당별 의석이 IPU에 아직 입력되지 않아, 직전 선거(${kdate(le.seatsFrom.from)}) 결과를 표시합니다.</p>` : ''}
    ${le.seats?.length ? `${partiesBar(le, cap)}
      <p class="ch-m">${majority === true ? `<b>${esc(largest.name)}</b> 단독 과반(${largest.seats}/${cap}석)` : majority === false ? `과반 정당 없음 · 최대 정당 ${esc(largest.name)} ${largest.seats}석` : ''}
        ${le.check === 'exceeds_capacity' ? '<span class="ip-flag">정당별 의석 합이 정원보다 많습니다(초과의석·정원 변경·자료 불일치 가능). IPU 원문을 확인하십시오.</span>' : ''}</p>`
      : '<p class="muted">정당별 의석 자료가 없습니다(비경쟁 선거·자료 미입력 등). 임의로 채우지 않습니다.</p>'}
    <p class="ch-src"><a href="${esc(ch.url)}" target="_blank" rel="noopener noreferrer">IPU Parline 원문 ↗</a>${ch.history?.length ? ` · 1990년 이후 선거 ${ch.history.length}회` : ''}</p></section>`;
}
function inspectorHtml(iso) {
  const c = C(iso); if (!c) return '';
  const date = S.year ? `${S.year}-07-01` : TODAY;
  const hos = officeAt(c.offices?.hos, date), hog = officeAt(c.offices?.hog, date);
  const same = hos.now && hog.now && hos.now.qid === hog.now.qid;
  const rv = regimeAt(c, S.year);
  const flag = c.wd?.flag ? `<img class="ip-flag-img" src="https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(c.wd.flag)}?width=96" alt="${esc(c.name)} 국기" width="48" height="32" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
  const inCmp = S.cmp.includes(iso);
  const ei = electionInfo(c);
  const arc = S.arc && S.arc === iso && mentions().korea[iso];
  return `<article class="ip" data-iso="${iso}">
    <header class="ip-h">${flag}<div><h3>${esc(c.name)}</h3><p>${esc(c.en)}${c.subregion ? ` · ${esc(c.subregion)}` : ''}</p></div></header>
    <div class="ip-tools">
      <button type="button" class="at-btn" data-at-cmp="${iso}" aria-pressed="${inCmp}">${inCmp ? '비교에서 빼기' : '비교에 담기'}</button>
      <button type="button" class="at-btn" data-at-share="${iso}">링크 복사</button>
      <button type="button" class="at-btn" data-at-brief="${iso}">요약 복사</button>
    </div>
    ${S.year ? `<p class="ip-time">기준일 <b>${kdate(date)}</b> 당시 자료 · 의회와 보도는 현재 기준 <button type="button" class="at-link" data-at-now>현재로</button></p>` : ''}
    ${arc ? `<section class="ip-sec ip-arc"><h4>한국–${esc(c.name)} 보도 연결 <small>보도상 함께 언급 · 정책 영향 미검증</small></h4>
      <ol class="flist">${arc.slice(0, 6).map((x) => ctx.foreignRow(x, { compact: true })).join('')}</ol></section>` : ''}
    <section class="ip-sec"><h4>정치체제 <small>V-Dem RoW · ${S.year && rv != null ? `${Math.min(S.year, c.regime.last)}년` : c.regime ? `${c.regime.last}년` : ''}</small></h4>
      ${rv == null ? '<p class="muted">분류 자료가 없습니다.</p>' : `<p class="ip-reg"><i style="background:${colorOf('regime', String(rv))}"></i><b>${REGIME_KO[rv]}</b>${c.wd?.gov?.length ? `<span class="ip-sub">정부 형태(위키데이터 표기): ${esc(c.wd.gov.slice(0, 3).join(', '))}</span>` : ''}</p>${regimeStrip(c)}`}</section>
    <section class="ip-sec"><h4>행정부 <small>위키데이터 · ${S.year ? kdate(date) : '현재'}</small></h4>
      <dl class="ip-gov">${personLine(c.wd?.hosOffice ? `국가원수 · ${esc(c.wd.hosOffice)}` : '국가원수', hos, date)}${same ? '<div class="ip-p"><dt>정부수반</dt><dd>국가원수와 같은 인물</dd></div>' : personLine(c.wd?.hogOffice && c.wd.hogOffice !== c.wd.hosOffice ? `정부수반 · ${esc(c.wd.hogOffice)}` : '정부수반', hog, date)}</dl>
      <p class="ip-note">소속 정당은 인물의 현재 소속이며 당시 소속과 다를 수 있습니다. 집권 연합 구성은 아직 수집하지 않습니다.</p></section>
    <section class="ip-sec"><h4>의회 <small>IPU Parline · 최근 선거 결과 기준</small></h4>
      ${(c.parliament || []).map(chamberHtml).join('') || '<p class="muted">IPU 의회 자료가 없습니다.</p>'}</section>
    <section class="ip-sec"><h4>선거 일정 <small>IPU</small></h4>
      <p>${ei.recent ? `최근 <b>${kdate(ei.recent.date)}</b> ${esc(ei.recent.ch.name)} 선거 실시 · ` : ''}${ei.next ? `다음 <b>${kdate(ei.next.date)}</b> ${esc(ei.next.ch.name)} <small>(예상일, ${daysFrom(ei.next.date)}일 뒤)</small>` : '예정 선거 자료 없음'}</p></section>
    <section class="ip-sec"><h4>정당 이념 분류</h4><p class="muted">미제공 — 정당 이념 지표(CHES·Manifesto Project)는 아직 연동하지 않았습니다. 보도 언급량으로 이념이나 지지도를 추정하지 않습니다.</p></section>
    <section class="ip-sec" id="atNewsSec"><h4>최근 정치 보도 <small>해외 주요 매체</small>
      <span class="seg at-per" role="group" aria-label="기간">${[['1d', '24시간'], ['7d', '7일'], ['30d', '30일']].map(([k, l]) => `<button type="button" data-at-per="${k}" aria-pressed="${S.period === k}">${l}</button>`).join('')}</span></h4>
      <div class="at-news" data-at-news="${iso}"><div class="skel"><i></i><i></i><i></i></div></div></section>
    <section class="ip-sec"><h4>한국 관련 <small>보도 기반 · 공식 관계 자료 아님</small></h4>
      <div class="at-kor" data-at-kor="${iso}"><div class="skel"><i></i><i></i></div></div>
      <p class="ip-src"><a href="https://www.korea.kr/search/searchMain.do?srchWord=${encodeURIComponent(c.name)}" target="_blank" rel="noopener noreferrer">정책브리핑에서 ‘${esc(c.name)}’ 검색 ↗</a> · <a href="https://www.mofa.go.kr/www/brd/m_4080/list.do?srchFr=&srchTo=&srchWord=${encodeURIComponent(c.name)}&srchTp=0" target="_blank" rel="noopener noreferrer">외교부 보도자료 검색 ↗</a></p></section>
    <footer class="ip-foot">자료 기준 ${kdate(W.meta.as_of.slice(0, 10))} 수집 · <button type="button" class="at-link" data-at-sources>출처와 갱신 상태</button></footer>
  </article>`;
}
function briefingData() {
  const changes = []; const recentE = []; const nextE = [];
  for (const [iso, c] of Object.entries(W.countries)) {
    for (const [role, list] of [['정부수반', c.offices?.hog], ['국가원수', c.offices?.hos]]) for (const x of list || []) {
      if (x.from && daysFrom(x.from) <= 0 && daysFrom(x.from) >= -180) changes.push({ iso, role, ...x });
    }
    for (const ch of c.parliament || []) {
      const le = ch.lastElection; if (!le) continue;
      if (le.from && daysFrom(le.from) <= 0 && daysFrom(le.from) >= -75) recentE.push({ iso, ch, le });
      if (le.nextExpected && daysFrom(le.nextExpected) > 0 && daysFrom(le.nextExpected) <= 150) nextE.push({ iso, ch, date: le.nextExpected });
    }
  }
  changes.sort((a, b) => b.from.localeCompare(a.from));
  // 같은 사람이 두 직위(대통령제)로 겹치면 하나로
  const seen = new Set(); const ch2 = changes.filter((x) => { const k = `${x.iso}${x.qid}`; if (seen.has(k)) return false; seen.add(k); return true; });
  recentE.sort((a, b) => b.le.from.localeCompare(a.le.from)); nextE.sort((a, b) => a.date.localeCompare(b.date));
  const att = Object.entries(mentions().res).filter(([iso]) => C(iso)).sort((a, b) => b[1].length - a[1].length).slice(0, 8);
  return { changes: ch2.slice(0, 10), recentE: recentE.slice(0, 8), nextE: nextE.slice(0, 8), att };
}
function briefingHtml() {
  const b = briefingData();
  const nm = (iso) => `<button type="button" class="at-cn" data-at-go="${iso}">${esc(C(iso)?.name || iso)}</button>`;
  return `<div class="br">
    <header class="br-h"><h3>오늘의 세계 정치 브리핑</h3><p>${kdate(TODAY)} · 확인된 변동과 보도 관심을 나눠 봅니다</p>
      <button type="button" class="at-btn" data-at-brief="world">브리핑 복사</button></header>
    <section class="br-s"><h4><span class="tag-v">확인된 변동</span> 최근 180일 국가원수·정부수반 취임 <small>위키데이터</small></h4>
      <ol class="br-l">${b.changes.map((x) => `<li><time>${kdate(x.from)}</time><div>${nm(x.iso)} ${x.role} <a href="${wdUrl(x.qid)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.name)}</b></a>${x.parties[0] ? ` <small>${esc(x.parties[0].name)}</small>` : ''}</div></li>`).join('') || '<li class="muted">없음</li>'}</ol></section>
    <section class="br-s"><h4><span class="tag-v">확인된 변동</span> 최근 75일 실시된 의회 선거 <small>IPU</small></h4>
      <ol class="br-l">${b.recentE.map((x) => `<li><time>${kdate(x.le.from)}</time><div>${nm(x.iso)} ${esc(x.ch.name)} <small>${x.le.seatsFrom || !x.le.seats.length ? '정당별 결과 IPU 미입력' : `최대 정당 ${esc(x.le.seats[0].name)} ${x.le.seats[0].seats}석`}</small></div></li>`).join('') || '<li class="muted">없음</li>'}</ol></section>
    <section class="br-s"><h4><span class="tag-n">다음 일정</span> 150일 내 예정 의회 선거 <small>IPU 예상일 · 확정 아님</small></h4>
      <ol class="br-l">${b.nextE.map((x) => `<li><time>${kdate(x.date)}</time><div>${nm(x.iso)} ${esc(x.ch.name)} <small>${daysFrom(x.date)}일 뒤</small></div></li>`).join('') || '<li class="muted">없음</li>'}</ol></section>
    <section class="br-s"><h4><span class="tag-m">보도 관심</span> 해외 매체 제목 언급 상위 <small>지지도·위험도 아님</small></h4>
      <ol class="br-att">${b.att.map(([iso, l]) => `<li>${nm(iso)}<span class="bar"><i style="width:${Math.round((l.length / (b.att[0]?.[1].length || 1)) * 100)}%"></i></span><b>${l.length}</b></li>`).join('') || '<li class="muted">해외 토픽 자료를 불러오는 중이거나 없습니다.</li>'}</ol></section>
  </div>`;
}
function briefText(iso) {
  if (iso === 'world') {
    const b = briefingData();
    return [`[국정 상황판 · 세계 정치 브리핑] ${kdate(TODAY)}`, '■ 최근 국가원수·정부수반 취임(위키데이터)', ...b.changes.slice(0, 6).map((x) => `- ${kdate(x.from)} ${C(x.iso).name} ${x.role} ${x.name}${x.parties[0] ? `(${x.parties[0].name})` : ''}`),
      '■ 최근 의회 선거(IPU)', ...b.recentE.slice(0, 5).map((x) => `- ${kdate(x.le.from)} ${C(x.iso).name} ${x.ch.name}`),
      '■ 예정 의회 선거(IPU 예상일)', ...b.nextE.slice(0, 5).map((x) => `- ${kdate(x.date)} ${C(x.iso).name} ${x.ch.name}`),
      `출처: Wikidata, IPU Parline, V-Dem · ${location.origin}/?v=global`].join('\n');
  }
  const c = C(iso); const hos = officeAt(c.offices?.hos).now, hog = officeAt(c.offices?.hog).now; const ch = lower(c); const le = ch?.lastElection; const ei = electionInfo(c);
  const rv = regimeAt(c, null);
  return [`[국정 상황판 · ${c.name}] ${kdate(TODAY)} 기준`, rv != null ? `- 정치체제: ${REGIME_KO[rv]} (V-Dem ${c.regime.last})` : '- 정치체제: 분류 없음',
    hos ? `- 국가원수: ${hos.name}${hos.parties[0] ? `(${hos.parties[0].name})` : ''}, ${kdate(hos.from)} 취임` : '',
    hog && hog.qid !== hos?.qid ? `- 정부수반: ${hog.name}${hog.parties[0] ? `(${hog.parties[0].name})` : ''}, ${kdate(hog.from)} 취임` : '',
    le?.seats?.length ? `- ${ch.name}: ${le.seats.slice(0, 3).map((p) => `${p.name} ${p.seats}`).join(', ')} (정원 ${ch.statutory || le.seatsSum}, ${kdate(le.seatsFrom?.from || le.from)} 선거)` : '',
    ei.next ? `- 다음 의회 선거: ${kdate(ei.next.date)} (IPU 예상일)` : '', `출처: V-Dem, Wikidata, IPU Parline · ${location.origin}/?v=global&c=${iso}`].filter(Boolean).join('\n');
}
function sourcesHtml() {
  const ST = { ok: '정상', partial: '일부 실패', failed: '실패' };
  return `<div class="srcs"><p class="dw-note" style="margin-top:0">정치 구조 자료는 수집 시점의 스냅샷입니다. 실패한 소스는 이전 스냅샷을 유지하고 아래에 표시합니다.</p>
    <ol>${Object.values(W.meta.sources).map((s) => `<li><b>${esc(s.provider)}</b> <span class="st st-${s.freshness_status}">${ST[s.freshness_status] || s.freshness_status}</span>
      <dl><div><dt>범위</dt><dd>${esc(s.coverage || '-')}</dd></div><div><dt>버전</dt><dd>${esc(s.dataset_version || '-')}</dd></div><div><dt>갱신 주기</dt><dd>${esc(s.update_frequency || '-')}</dd></div>
      <div><dt>이용 조건</dt><dd>${esc(s.terms_of_use || '-')}</dd></div><div><dt>수집 시각</dt><dd>${esc(s.retrieved_at?.replace('T', ' ').slice(0, 16) || '-')} UTC</dd></div>${s.failure_reason ? `<div><dt>실패 사유</dt><dd>${esc(s.failure_reason)}</dd></div>` : ''}</dl>
      ${s.note ? `<p class="dw-note">${esc(s.note)}</p>` : ''}<a href="${esc(s.source_url)}" target="_blank" rel="noopener noreferrer">원문 ↗</a></li>`).join('')}</ol>
    <p class="dw-note">보도 자료: Google 뉴스 RSS 검색(해외 주요 매체 약 50곳 필터, 제목 기계 번역). 보도량은 관심도 신호이며 정치적 지지·위험의 척도가 아닙니다.</p></div>`;
}
function compareHtml() {
  const list = S.cmp.map(C).filter(Boolean);
  if (!list.length) return '<p class="muted">비교할 나라를 지도에서 고른 뒤 ‘비교에 담기’를 누르십시오. 최대 3개국.</p>';
  const row = (label, f) => `<tr><th scope="row">${label}</th>${list.map((c) => `<td>${f(c)}</td>`).join('')}</tr>`;
  return `<div class="cmp-t"><table><thead><tr><th></th>${list.map((c) => `<th scope="col">${esc(c.name)} <button type="button" class="at-link" data-at-cmp="${c.iso2}">빼기</button></th>`).join('')}</tr></thead><tbody>
    ${row('정치체제 (V-Dem)', (c) => { const v = regimeAt(c, null); return v == null ? '-' : `${REGIME_KO[v]} <small>${c.regime.last}</small>`; })}
    ${row('국가원수', (c) => { const o = officeAt(c.offices?.hos).now; return o ? `${esc(o.name)}<small>${kdate(o.from)}~</small>` : '-'; })}
    ${row('정부수반', (c) => { const o = officeAt(c.offices?.hog).now; return o ? `${esc(o.name)}<small>${o.parties[0] ? esc(o.parties[0].name) : ''}</small>` : '-'; })}
    ${row('하원·단원 정원', (c) => lower(c)?.statutory ?? '-')}
    ${row('최대 정당 (최근 선거)', (c) => { const le = lower(c)?.lastElection; return le?.seats?.length ? `${esc(le.seats[0].name)} ${le.seats[0].seats}석<small>${kdate(le.seatsFrom?.from || le.from)}</small>` : '-'; })}
    ${row('단일 정당 과반', (c) => ({ maj: '예', split: '아니오', nos: '자료 없음', x: '자료 없음' })[parlClass(c)])}
    ${row('다음 의회 선거', (c) => { const n = electionInfo(c).next; return n ? `${kdate(n.date)}<small>예상일</small>` : '-'; })}
    ${row('보도 언급 (최근)', (c) => `${mentions().res[c.iso2]?.length || 0}건`)}
  </tbody></table></div><p class="dw-note">출처: V-Dem RoW, Wikidata, IPU Parline, 해외 주요 매체 제목. 값이 없는 칸은 자료가 없는 것이며 추정하지 않았습니다.</p>`;
}

/* ── 상호작용 ── */
function writeURL() {
  const p = new URLSearchParams(location.search);
  p.set('v', 'global');
  const set = (k, v) => (v ? p.set(k, v) : p.delete(k));
  set('c', S.sel); set('m', S.mode !== 'regime' ? S.mode : ''); set('y', S.year ? String(S.year) : ''); set('cmp', S.cmp.join(',')); set('r', S.region !== 'all' ? S.region : '');
  history.replaceState(null, '', `${location.pathname}?${p}`);
}
function readURL() {
  const p = new URLSearchParams(location.search);
  const c = (p.get('c') || '').toUpperCase(); S.sel = C(c) ? c : null;
  S.mode = MODE_KEYS.includes(p.get('m')) ? p.get('m') : 'regime';
  const y = +p.get('y'); S.year = y >= 1946 && y <= W.meta.regimeYear ? y : null;
  S.cmp = (p.get('cmp') || '').toUpperCase().split(',').filter((x) => C(x)).slice(0, 3);
  S.region = REGIONS.some(([k]) => k === p.get('r')) ? p.get('r') : 'all';
}
function renderChrome() {
  $a('atModes').innerHTML = MODE_KEYS.map((k) => `<button type="button" data-at-mode="${k}" aria-pressed="${S.mode === k}"><b>${MODES[k].name}</b></button>`).join('');
  $a('atRegions').innerHTML = REGIONS.map(([k, l]) => `<button type="button" data-at-region="${k}" aria-pressed="${S.region === k}">${l}</button>`).join('');
  $a('atLegend').innerHTML = legendHtml();
  $a('atNote').textContent = MODES[S.mode].note;
  $a('atStatus').innerHTML = `${freshness()}<span>정치 구조 ${kdate(W.meta.as_of.slice(0, 10))} 수집</span>`;
  $a('atCmpBtn').textContent = `비교 ${S.cmp.length}`; $a('atCmpBtn').disabled = !S.cmp.length;
  const tl = $a('atTime');
  tl.classList.toggle('off', !MODES[S.mode].time && !S.sel);
  $a('atYear').max = W.meta.regimeYear + 1;
  $a('atYear').value = S.year ?? W.meta.regimeYear + 1;
  $a('atYearV').textContent = S.year ? `${S.year}년` : '현재';
  $a('atTimeNote').textContent = S.year ? (MODES[S.mode].time ? `${S.year}년 정치체제 · 선택 국가는 ${S.year}년 7월 1일 당시 국가원수·정부수반` : '이 보기는 현재 자료만 있어 시점 이동은 국가 정보의 행정부에만 적용됩니다') : `현재 · 정치체제는 최신 분류 연도(${W.meta.regimeYear})`;
  $a('atTicks').innerHTML = ticksHtml();
  $a('atProj').setAttribute('aria-pressed', S.proj === 'mercator');
  $a('atProj').textContent = S.proj === 'globe' ? '평면 지도' : '지구본';
}
function ticksHtml() {
  const c = C(S.sel); if (!c) return '';
  const min = 1946, max = W.meta.regimeYear + 1;
  const pos = (y) => `${((y - min) / (max - min)) * 100}%`;
  const ev = [];
  for (const ch of c.parliament || []) for (const d of ch.history || []) ev.push({ y: +d.slice(0, 4), k: 'e', t: `${d} ${ch.name} 선거` });
  for (const x of [...(c.offices?.hog || []), ...(c.offices?.hos || [])]) if (x.from && x.from >= '1946') ev.push({ y: +x.from.slice(0, 4), k: 'o', t: `${x.from} ${x.name} 취임` });
  return ev.filter((e) => e.y >= min && e.y <= max).map((e) => `<i class="tk tk-${e.k}" style="left:${pos(e.y)}" title="${esc(e.t)}"></i>`).join('');
}
function renderSide() {
  const box = $a('atSide');
  if (S.sel && !compact()) { box.innerHTML = `<button type="button" class="at-back" data-at-clear>← 세계 브리핑</button>${inspectorHtml(S.sel)}`; loadNews(S.sel, box); }
  else box.innerHTML = briefingHtml();
  box.scrollTop = 0;
}
function select(iso, { from = 'map' } = {}) {
  if (!C(iso)) return;
  if (from !== 'arc') S.arc = null;
  S.sel = iso; writeURL(); paint(); renderChrome(); fly(iso); setRotate(false);
  if (compact()) {
    $a('atMap').scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
    ctx.openSheet(`국가 정보 · ${C(iso).name}`, inspectorHtml(iso), (root) => loadNews(iso, root));
  } else renderSide();
}
function clearSel() { S.sel = null; S.arc = null; writeURL(); paint(); renderChrome(); renderSide(); }

const newsCache = new Map();
async function loadNews(iso, root) {
  const c = C(iso); if (!c) return;
  const key = `${iso}|${S.period}`;
  const box = root.querySelector(`[data-at-news="${iso}"]`), kbox = root.querySelector(`[data-at-kor="${iso}"]`);
  if (!box) return;
  let r = newsCache.get(key);
  if (!r) {
    try {
      const res = await fetch(`/api/intel?c=${iso}&en=${encodeURIComponent(c.en)}&ko=${encodeURIComponent(c.name)}&p=${S.period}`);
      if (!res.ok) throw new Error(res.status);
      r = await res.json(); newsCache.set(key, r);
    } catch { box.innerHTML = '<p class="muted">보도를 불러오지 못했습니다.</p>'; if (kbox) kbox.innerHTML = ''; return; }
  }
  if (!box.isConnected) return;
  const per = { '1d': '24시간', '7d': '7일', '30d': '30일' }[S.period];
  box.innerHTML = `<p class="at-att"><span class="tag-m">보도 관심</span> 최근 ${per} 해외 주요 매체 ${r.attention.outlets}곳 · 기사 ${r.attention.articles}건${r.attention.capped ? '+' : ''} <small>검색 상한 100건 · 지지도 아님</small></p>
    ${r.politics.length ? `<ol class="flist">${r.politics.map((x) => ctx.foreignRow(x, { compact: true, thumb: true })).join('')}</ol>` : '<p class="muted">해당 기간 주요 매체 기사가 없습니다.</p>'}`;
  if (kbox) kbox.innerHTML = `${r.korea.length ? `<h5>해외 매체</h5><ol class="flist">${r.korea.map((x) => ctx.foreignRow(x, { compact: true })).join('')}</ol>` : ''}
    ${r.domestic.length ? `<h5>국내 언론</h5><ol class="feed">${r.domestic.map((x) => `<li><time>${ctx.stamp(x.publishedAt)}</time><div><a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer"><span class="hl">${esc(x.title)}</span></a><div class="meta"><span>${esc(x.source)}</span></div></div></li>`).join('')}</ol>` : ''}
    ${!r.korea.length && !r.domestic.length ? '<p class="muted">최근 한국 관련 보도가 없습니다.</p>' : ''}`;
}

function bind() {
  const root = document.getElementById('v-global');
  root.addEventListener('click', onClick);
  document.getElementById('detail').addEventListener('click', onClick);
  $a('atYear').addEventListener('input', (e) => {
    const v = +e.target.value; S.year = v > W.meta.regimeYear ? null : v;
    renderChrome(); paint(); writeURL();
    if (S.sel && !compact()) renderSide();
  });
  const sIn = $a('atSearch');
  $a('atList').innerHTML = Object.values(W.countries).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map((c) => `<option value="${esc(c.name)}">${esc(c.en)}</option>`).join('');
  const go = () => {
    const q = sIn.value.trim().toLowerCase(); if (!q) return;
    const hit = Object.values(W.countries).find((c) => c.name.toLowerCase() === q || c.en.toLowerCase() === q || c.iso2.toLowerCase() === q)
      || Object.values(W.countries).find((c) => c.name.toLowerCase().includes(q) || c.en.toLowerCase().includes(q));
    if (hit) { select(hit.iso2); sIn.value = ''; sIn.blur(); } else ctx.toast('찾는 나라가 없습니다');
  };
  sIn.addEventListener('change', go);
  sIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}
async function copy(text, msg) { try { await navigator.clipboard.writeText(text); ctx.toast(msg); } catch { ctx.toast('복사하지 못했습니다'); } }
function onClick(e) {
  const t = e.target.closest('[data-at-mode],[data-at-region],[data-at-go],[data-at-cmp],[data-at-share],[data-at-brief],[data-at-per],[data-at-clear],[data-at-now],[data-at-sources],#atCmpBtn,#atProj,#atRotate,#atShareAll,#atHome');
  if (!t) return;
  const d = t.dataset;
  if (d.atMode) { S.mode = d.atMode; if (!MODES[S.mode].time && S.year && !S.sel) S.year = null; renderChrome(); paint(); writeURL(); if (!S.sel || compact()) renderSide(); }
  else if (d.atRegion) { S.region = d.atRegion; renderChrome(); paint(); writeURL(); }
  else if (d.atGo) { if (document.getElementById('detail').open) document.getElementById('detail').close(); select(d.atGo); }
  else if (d.atCmp) {
    const i = d.atCmp; S.cmp = S.cmp.includes(i) ? S.cmp.filter((x) => x !== i) : [...S.cmp, i].slice(-3);
    paint(); renderChrome(); writeURL();
    t.setAttribute('aria-pressed', S.cmp.includes(i)); if (t.textContent.includes('비교')) t.textContent = S.cmp.includes(i) ? '비교에서 빼기' : '비교에 담기';
    if (t.closest('.cmp-t')) ctx.openSheet('국가 비교', compareHtml());
    ctx.toast(S.cmp.includes(i) ? `비교에 담았습니다 (${S.cmp.length}/3)` : '비교에서 뺐습니다');
  }
  else if (d.atShare) copy(`${location.origin}/?v=global&c=${d.atShare}`, '링크를 복사했습니다');
  else if (d.atBrief) copy(briefText(d.atBrief), '요약을 복사했습니다');
  else if (d.atPer) { S.period = d.atPer; const root = t.closest('.ip')?.parentElement || document; root.querySelectorAll('[data-at-per]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.atPer === S.period)); const n = root.querySelector('[data-at-news]'); if (n) n.innerHTML = '<div class="skel"><i></i><i></i><i></i></div>'; loadNews(S.sel, root); }
  else if ('atClear' in d) clearSel();
  else if ('atNow' in d) { S.year = null; renderChrome(); paint(); writeURL(); if (compact() && S.sel) ctx.openSheet(`국가 정보 · ${C(S.sel).name}`, inspectorHtml(S.sel), (r) => loadNews(S.sel, r)); else renderSide(); }
  else if ('atSources' in d) ctx.openSheet('출처와 갱신 상태', sourcesHtml());
  else if (t.id === 'atCmpBtn') ctx.openSheet('국가 비교', compareHtml());
  else if (t.id === 'atProj') { S.proj = S.proj === 'globe' ? 'mercator' : 'globe'; map?.setProjection({ type: S.proj }); renderChrome(); }
  else if (t.id === 'atRotate') setRotate(!S.rotate);
  else if (t.id === 'atShareAll') { writeURL(); copy(location.href, '현재 화면 링크를 복사했습니다'); }
  else if (t.id === 'atHome') { clearSel(); if (map) reduced() ? map.jumpTo({ center: [127, 30], zoom: compact() ? 0.9 : 1.7 }) : map.flyTo({ center: [127, 30], zoom: compact() ? 0.9 : 1.7 }); }
}

function fallbackList() {
  $a('atMap').innerHTML = `<div class="at-fb"><p><b>3D 지도를 표시할 수 없는 환경입니다</b> (WebGL 미지원 또는 지도 라이브러리 로드 실패). 아래 목록에서 나라를 고르면 같은 정보를 볼 수 있습니다.</p>
    <ol>${Object.values(W.countries).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map((c) => `<li><button type="button" data-at-go="${c.iso2}"><i style="background:${colorOf(S.mode, classOf(c.iso2))}"></i>${esc(c.name)}</button></li>`).join('')}</ol></div>`;
}

/* ── 진입점 ── */
let mounted = false;
export async function mountAtlas(context) {
  ctx = context;
  if (mounted) { refresh(); return; }
  mounted = true;
  const [w, g] = await Promise.all([fetch(`data/intel/world.json?v=${V}`).then((r) => r.json()), fetch(`data/intel/geo.json?v=${V}`).then((r) => r.json())]);
  W = w; G = g;
  readURL(); bind(); renderChrome(); renderSide();
  $a('atLoading').hidden = false;
  if (!webgl()) { fallbackList(); $a('atLoading').hidden = true; return; }
  try { await initMap(); } catch (e) { console.error(e); fallbackList(); }
  $a('atLoading').hidden = true;
  if (S.sel && compact()) {} // 휴대폰은 링크로 들어와도 시트를 자동으로 열지 않는다(지도부터 보이게)
}
// 해외 토픽·세계가 본 한국 자료가 새로 오면 보도 집중 레이어와 브리핑을 다시 계산
export function refresh() {
  if (!W) return;
  mentionCache = null;
  readURL(); paint(); renderChrome();
  if (!S.sel || compact()) renderSide();
  map?.resize();
}
