// 국정 상황판 · 브리핑 — 강남·서초 생활권과 당·서울·중앙의 기회를 한 화면에 (의존성 0). 자료: /api/opportunities (서울 리전)
import { keyOf, rankItems, reasons, ddayLabel, ageDays, kstDay, expired, domainsOf, DOMAINS, DOMAIN_LABEL, LIFE, GRADE } from './lib.mjs?v=9';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
const KD = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' });
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
};
const S = { filter: ['all', 'realty', 'ai', 'policy', 'youth', 'life', 'star', 'etc'].includes(store.get('b4-filter', 'all')) ? store.get('b4-filter', 'all') : 'all', sort: 'score', data: null, err: null, loading: false, limit: 20 };
const seen = new Set(store.get('bf2-seen', []));     // 지난 방문까지 본 공고
const stars = new Set(store.get('bf2-star', []));
const fresh = new Set();                              // 이번 방문에서 새로 나타난 공고
const CACHE = 'b4-cache-v1';                          // 마지막으로 받은 화면 — 다시 열면 먼저 보여 주고 뒤에서 새로 읽는다
{ const c = store.get(CACHE, null); if (c?.feed && Date.now() - Date.parse(c.generatedAt) < 36 * 3600e3) { S.data = c; S.cached = true; } }

/* ── 작은 부품 ── */
const md = (d) => (d ? `${+d.slice(5, 7)}.${+d.slice(8, 10)}` : '');
const wd = (d) => WD[new Date(`${d}T00:00:00Z`).getUTCDay()];
const link = (x, inner, cls = '') => `<a class="${cls}" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"${x.s ? ` data-open="${esc(keyOf(x))}"` : ''}>${inner}</a>`;
const srcBy = () => new Map((S.data?.sources || []).map((s) => [s.id, s]));
const ZONE_TONE = { 강남: 'gn', 서초: 'sc', '강남·서초': 'gn', 서울: 'se' };
function thumb(x, cls = 'th') {
  const s = srcBy().get(x.source) || {};
  const img = x.image || s.image;
  const ini = esc((x.org || s.name || x.sourceName || '').replace(/^(더불어민주당|서울특별시|서울청년포털|서초구청|강남구청|서초구의회|서울시|스타필드 코엑스몰)\s*/, '').slice(0, 1) || '·');
  return `<span class="${cls} t-${ZONE_TONE[x.zone] || 'nn'}${x.image ? ' is-photo' : ''}" aria-hidden="true"><b>${ini}</b>${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
function pill(x) {
  const l = ddayLabel(x.s.dl);
  if (!l) return '';
  const hot = x.s.dl.kind === 'apply' && x.s.dl.left <= 3;
  return `<span class="pill${hot ? ' hot' : ''}${x.s.dl.kind !== 'apply' ? ' ev' : ''}">${esc(l)}</span>`;
}
function metaLine(x) {
  const org = x.org || x.sourceName || '';
  const bits = [`<span class="m-org">${esc(org)}</span>`];
  const pl = x.place && !(org && (x.place.includes(org) || org.includes(x.place))) ? x.place : '';
  if (pl) bits.push(`<span class="m-pl">${esc(pl)}</span>`);
  if (x.period?.end) bits.push(`<span class="m-dt">신청 ~${md(x.period.end)}</span>`);
  else if (x.when?.start) bits.push(`<span class="m-dt">${x.when.end && x.when.end !== x.when.start ? `${md(x.when.start)}–${md(x.when.end)}` : `${md(x.when.start)}(${wd(x.when.start)})`}</span>`);
  else if (x.date) { const a = ageDays(x.date, Date.now()); bits.push(`<span class="m-dt">${a === 0 ? '오늘 게시' : a === 1 ? '어제 게시' : `${md(x.date)} 게시`}</span>`); }
  return bits.join('');
}
const chips = (x) => reasons(x, x.s).map((r) => `<em>${esc(r)}</em>`).join('');
// 한 줄 요지: 공고문의 '내용' 항목 → 첫 안내 문장(제목 되풀이는 뺌). 원문에 없으면 비운다
function gistOf(x) {
  const what = x.points?.find?.(([k]) => k === '무엇')?.[1];
  if (what) return what;
  const g = String(x.gist || '').replace(x.title, '').replace(/^[\s,·\-]+/, '').trim();
  return g.length >= 12 ? g : '';
}
const gistLine = (x) => { const g = gistOf(x); return g ? `<span class="gs">${esc(g)}</span>` : ''; };

/* ── 분류 탭: 관심 분야(부동산·AI·정책·청년)가 기본, 나머지는 '기타'로 따로 ── */
const dOf = (x) => (x.d ??= domainsOf(x));
const isFocus = (x) => dOf(x).length > 0;
const FILTERS = [
  ['all', '관심 분야', isFocus],
  ...DOMAINS.map(([k, l]) => [k, l, (x) => dOf(x).includes(k)]),
  ['life', '강남·서초', (x) => isFocus(x) && LIFE.has(x.zone)],
  ['star', '★ 관심', (x) => stars.has(keyOf(x))],
  ['etc', '기타', (x) => !isFocus(x)],
];
const pass = (id) => (FILTERS.find((f) => f[0] === id) || FILTERS[0])[2];
const fLabel = (id) => (FILTERS.find((f) => f[0] === id) || FILTERS[0])[1];
function tabs(feed) {
  const el = $('#b4Filter');
  el.innerHTML = FILTERS.map(([id, label, fn]) => {
    const n = feed.filter(fn).length;
    if (!n && id !== 'all' && id !== S.filter && !DOMAIN_LABEL[id]) return '';
    return `<button type="button" role="radio" class="${DOMAIN_LABEL[id] ? `f-${id}` : id === 'etc' ? 'f-etc' : ''}" aria-checked="${S.filter === id}" data-f="${esc(id)}">${esc(label)}<span>${n}</span></button>`;
  }).join('');
  $('#b4Sort').innerHTML = [['score', '추천순'], ['deadline', '마감순'], ['date', '최신순']]
    .map(([v, l]) => `<button type="button" role="radio" aria-checked="${S.sort === v}" data-s="${v}">${l}</button>`).join('');
}

/* ── 요약: 네 분야의 지금 열린 수 ── */
function hero(feed, ranked, now) {
  const focus = ranked.filter((x) => x.s.grade !== 'etc');
  const soon = focus.filter((x) => x.s.dl?.kind === 'apply' && x.s.dl.left <= 3).length;
  $('#b4Date').textContent = `데일리 브리핑 · ${KD.format(new Date(now))}`;
  $('#b4Total').textContent = focus.length;
  $('#b4Sub').innerHTML = `사흘 안 마감 <b>${soon}</b><i>·</i>최우선 <b>${focus.filter((x) => x.s.grade === 'top').length}</b>${fresh.size ? `<i>·</i>새 공고 <b>${fresh.size}</b>` : ''}<i>·</i>기타 <b>${ranked.length - focus.length}</b>건은 아래로 접어 둠`;
  $('#b4Stats').innerHTML = DOMAINS.map(([k, l], i) => {
    const n = focus.filter((x) => x.s.d.includes(k)).length;
    return `<button type="button" class="b4st d-${k}${n ? '' : ' is-0'}" data-st="${k}"><b>${n}</b><span>${l}</span></button>`;
  }).join('');
}

/* ── 먼저 잡을 것(관심 분야 안에서만) ── */
function picks(ranked) {
  const el = $('#b4Picks');
  const top = ranked.filter((x) => x.s.grade !== 'etc').slice(0, 3);
  if (!top.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<header class="b4-sh"><h3 id="b4PicksH">먼저 잡을 기회</h3><span>관심 분야 · 점수 높은 순</span></header>
    <ol>${top.map((x, i) => `<li>${link(x, `
      <span class="pnum">${i + 1}</span>
      ${thumb(x, 'th th-lg')}
      <span class="bd"><span class="ti">${esc(x.title)}</span>${gistLine(x)}<span class="me">${metaLine(x)}</span><span class="why">${chips(x)}</span></span>
      ${pill(x)}`, 'pick')}</li>`).join('')}</ol>`;
}

/* ── 분야별 데스크: 잡지 섹션 1면처럼 대표 1건 + 이어지는 3건 ── */
const CHANNELS = {
  realty: [['SH 서울주택도시공사', 'https://www.i-sh.co.kr/'], ['LH 청약플러스', 'https://apply.lh.or.kr/'], ['청약홈', 'https://www.applyhome.co.kr/'], ['서울주거포털', 'https://housing.seoul.go.kr/'], ['한국부동산원', 'https://www.reb.or.kr/'], ['Q-Net 공인중개사·감정평가사', 'https://www.q-net.or.kr/']],
  ai: [['과학기술정보통신부', 'https://www.msit.go.kr/'], ['한국지능정보사회진흥원', 'https://www.nia.or.kr/'], ['정보통신산업진흥원', 'https://www.nipa.kr/'], ['K-Startup', 'https://www.k-startup.go.kr/']],
  policy: [['국민참여입법센터', 'https://opinion.lawmaking.go.kr/'], ['국민신문고', 'https://www.epeople.go.kr/'], ['민주주의 서울', 'https://democracy.seoul.go.kr/']],
  youth: [['온통청년', 'https://www.youthcenter.go.kr/'], ['서울청년포털', 'https://youth.seoul.go.kr/']],
};
const DESK_NOTE = { realty: '주택·청약·정비사업·공인중개·감정평가', ai: '인공지능·데이터·SW 교육과 지원', policy: '위원·서포터즈·공청회·당 참여', youth: '청년 대상 지원금·일자리·교육' };
const dayOf = (x) => (x.s.dl?.kind === 'apply' ? x.period.end : x.when?.start && x.when.start >= kstDay(Date.now()) ? x.when.start : x.when?.end || x.period?.end || null);
function cover(x, k, eager) {
  const d = dayOf(x);
  return `<span class="cph${x.image ? '' : ' none'} c-${k}">${x.image ? `<img src="${esc(x.image)}" alt="" loading="${eager ? 'eager' : 'lazy'}"${eager ? ' fetchpriority="high"' : ''} decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('none');this.remove()">` : ''}<span class="cph-org"><small>${esc(DOMAIN_LABEL[k] || '')}</small>${esc(x.org || x.sourceName)}</span>
    ${d ? `<span class="cal"><b>${md(d)}</b><small>${x.s.dl?.kind === 'apply' ? '마감' : wd(d)}</small></span>` : ''}</span>`;
}
function desks(ranked) {
  const used = new Set();
  // 열린 공고가 있는 분야를 앞에, 빈 분야는 맨 뒤에 한 줄로(번호는 보이는 순서)
  const order = [...DOMAINS].sort((a, b) => !ranked.some((x) => x.s.d.includes(a[0])) - !ranked.some((x) => x.s.d.includes(b[0])));
  const html = order.map(([k, l], i) => {
    const all = ranked.filter((x) => x.s.d.includes(k));
    const mine = all.filter((x) => !used.has(keyOf(x)));
    // 대표: 사진이 있는 상위 건을 앞으로(점수 2점 안쪽이면 사진을 우선)
    const best = mine[0] && (mine.find((x) => x.image && x.s.total >= mine[0].s.total - 2) || mine[0]);
    const rest = mine.filter((x) => x !== best).slice(0, 3);
    [best, ...rest].forEach((x) => x && used.add(keyOf(x)));
    const head = `<header class="dk-h"><span class="dk-n">${String(i + 1).padStart(2, '0')}</span><div><h3 id="dk-${k}">${esc(l)}</h3><p>${esc(DESK_NOTE[k])}</p></div><b class="dk-c">${all.length}<small>건</small></b></header>`;
    if (!best) {
      return `<section class="dk dk-${k} is-empty" aria-labelledby="dk-${k}">${head}
        <p class="dk-0">지금 감시 중인 게시판에 열린 ${esc(l)} 공고가 없습니다. 늘 확인할 공식 창구:</p>
        <ul class="dk-ch">${CHANNELS[k].map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${esc(n)}<span aria-hidden="true">↗</span></a></li>`).join('')}</ul></section>`;
    }
    return `<section class="dk dk-${k}" aria-labelledby="dk-${k}">${head}
      ${link(best, `${cover(best, k, i < 2)}<span class="cb">${pill(best)}<span class="ti">${esc(best.title)}</span>${gistLine(best)}<span class="me">${metaLine(best)}</span></span>`, 'card dk-lead')}
      ${rest.length ? `<ol class="dk-list">${rest.map((x) => `<li>${link(x, `<span class="ti">${esc(x.title)}</span><span class="me">${metaLine(x)}</span>`, 'dk-row')}${pill(x)}</li>`).join('')}</ol>` : ''}
      <footer class="dk-f">${all.length > 1 ? `<button type="button" data-f="${k}" data-go>${esc(l)} ${all.length}건 모두 보기</button>` : ''}${k === 'youth' ? '<a href="https://youth.seoul.go.kr/infoData/sprtInfo/list.do?key=2309150001" target="_blank" rel="noopener noreferrer">서울청년포털 ↗</a>' : ''}</footer>
    </section>`;
  });
  // 공고가 있는 분야는 두 단에 높이를 맞춰 흘리고(빈칸 없이), 빈 분야는 그 아래 한 줄씩
  const full = html.filter((h) => !h.includes('is-empty')), empty = html.filter((h) => h.includes('is-empty'));
  $('#b4Desks').innerHTML = `${full.length ? `<div class="dk-cols${full.length === 1 ? ' is-one' : ''}">${full.join('')}</div>` : ''}${empty.join('')}`;
}

/* ── 가로로 넘기는 사진 카드(강남·서초 / 청년 마감 임박) ── */
function rail(el, { id, kicker, title, sub, items, more }) {
  if (!items.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<header class="b4-sh"><div><p class="kk">${esc(kicker)}</p><h3 id="${id}">${esc(title)}</h3></div><span>${sub}</span></header>
    <div class="rail-wrap"><ol class="rail" tabindex="0" aria-label="${esc(title)}">${items.map((x, i) => {
      return `<li>${link(x, `
        ${cover(x, x.s.d[0] || 'etc', i < 4)}
        <span class="cb">${pill(x)}<span class="ti">${esc(x.title)}</span><span class="me">${esc(x.place || x.org || x.sourceName)}</span></span>`, 'card')}</li>`;
    }).join('')}</ol>
    <button type="button" class="nav prev" aria-label="이전">‹</button><button type="button" class="nav next" aria-label="다음">›</button></div>
    ${more || ''}`;
  const r = $('.rail', el);
  el.querySelector('.prev').onclick = () => r.scrollBy({ left: -r.clientWidth * 0.85, behavior: 'smooth' });
  el.querySelector('.next').onclick = () => r.scrollBy({ left: r.clientWidth * 0.85, behavior: 'smooth' });
}

/* ── 목록 행 ── */
function row(x) {
  const k = keyOf(x);
  return `<li class="it g-${x.s.grade}" data-k="${esc(k)}">
    ${link(x, `${thumb(x)}<span class="bd"><span class="ti">${fresh.has(k) ? '<i class="nw">새</i>' : ''}${esc(x.title)}</span><span class="me">${metaLine(x)}</span>${x.s.grade === 'top' || reasons(x, x.s).length ? `<span class="why">${x.s.grade === 'top' ? `<strong class="gr-top">${GRADE.top}</strong>` : ''}${chips(x)}</span>` : ''}</span>`, 'row')}
    <span class="end">${pill(x)}<button type="button" class="star" data-star aria-pressed="${stars.has(k)}" aria-label="관심 표시">${stars.has(k) ? '★' : '☆'}</button></span>
  </li>`;
}

/* ── 더불어민주당 ── */
const SHORT = { 'minjoo-notice': '공지', 'minjoo-press': '보도자료', 'minjoo-briefing': '논평·브리핑', 'minjoo-seoul': '서울시당', idp: '민주연구원' };
function party(d, ranked) {
  const el = $('#bfParty');
  const opp = ranked.filter((x) => x.group === '정당').slice(0, 5);
  const news = (d.party || []).filter((x) => x.kind === 'news').slice(0, 5);
  const ok = d.sources.filter((s) => s.group === '정당' && s.ok).length, all = d.sources.filter((s) => s.group === '정당').length;
  const s = srcBy().get('minjoo-notice') || {};
  el.innerHTML = `<header class="pa-h"><span class="pa-av" aria-hidden="true"><b>민</b>${s.image ? `<img src="${esc(s.image)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>
      <div><h3 id="bfPartyH">당에서 잡을 기회</h3><p>더불어민주당 게시판 ${all}곳 중 ${ok}곳 확인</p></div></header>
    ${opp.length ? `<ol class="pa-opp">${opp.map((x) => `<li>${link(x, `<span class="ti">${esc(x.title)}</span><span class="me">${esc(SHORT[x.source] || x.sourceName)}${x.date ? ` · ${md(x.date)}` : ''}</span>`)}</li>`).join('')}</ol>`
      : '<p class="none">지금 열린 참여·모집 글이 없습니다.</p>'}
    ${news.length ? `<p class="pcap">최근 당 소식</p><ol class="pa-news">${news.map((x) => `<li>${link(x, `<time>${md(x.date)}</time><span>${esc(x.title)}</span>`)}</li>`).join('')}</ol>` : ''}`;
}
function policies(d) {
  const pol = d.policies || [];
  $('#b4Pol').innerHTML = pol.length ? `<h3 id="b4PolH">서울시 청년정책</h3><ol>${pol.slice(0, 5).map((x) => `<li>${link(x, `<span class="pchip">${esc(x.cate || '정책')}</span><span class="ti">${esc(x.title)}</span>${x.summary ? `<span class="me">${esc(x.summary)}</span>` : ''}`)}</li>`).join('')}</ol>` : '';
}

/* ── 목록 묶음(정렬마다 다른 기준) ── */
function bucket(x) {
  if (S.sort === 'score') return x.s.grade === 'top' ? ['최우선', '10점 이상'] : x.s.grade === 'watch' ? ['주목', '7–9점'] : x.s.grade === 'etc' ? ['기타', '관심 분야 밖'] : ['그 밖', '6점 이하'];
  if (S.sort === 'deadline') {
    const l = x.s.dl?.left;
    return l == null ? ['날짜 미정', '상시·원문 확인'] : l === 0 ? ['오늘', ''] : l <= 3 ? ['사흘 안', ''] : l <= 7 ? ['이번 주', ''] : l <= 31 ? ['한 달 안', ''] : ['그 뒤', ''];
  }
  const a = x.s.age;
  return a == null ? ['날짜 없음', ''] : a <= 0 ? ['오늘', ''] : a === 1 ? ['어제', ''] : a <= 7 ? ['이번 주', ''] : ['그 전', ''];
}
function grouped(list, limit) {
  const n = new Map();
  for (const x of list) { const [k] = bucket(x); n.set(k, (n.get(k) || 0) + 1); }
  let last = null, out = '';
  for (const x of list.slice(0, limit)) {
    const [k, sub] = bucket(x);
    if (k !== last) { out += `<li class="b4-grp" aria-hidden="true"><b>${esc(k)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}<span>${n.get(k)}</span></li>`; last = k; }
    out += row(x);
  }
  return out;
}

/* ── 그리기 ── */
function render() {
  const d = S.data, now = Date.now();
  if (!d) {
    if (!S.err) {
      $('#b4Stats').innerHTML = DOMAINS.map(([k, l]) => `<span class="b4st is-sk d-${k}"><b>&nbsp;</b><span>${l}</span></span>`).join('');
      $('#b4Picks').innerHTML = `<header class="b4-sh"><h3 id="b4PicksH">먼저 잡을 기회</h3></header><ol class="b4-skl">${'<li><span class="sk sk-th"></span><span class="sk-bd"><span class="sk"></span><span class="sk sk-s"></span></span></li>'.repeat(3)}</ol>`;
    }
    $('#bfList').innerHTML = S.err ? `<li class="b4empty">게시판을 불러오지 못했습니다(${esc(S.err)}). 잠시 뒤 다시 확인합니다.</li>` : '<li class="b4empty"><span class="sk"></span><span class="sk"></span><span class="sk"></span></li>';
    return;
  }
  const today = kstDay(now), feed = (d.feed || d.items || []).filter((x) => !expired(x, today));
  const ranked = rankItems(feed, { now, seen });
  S.idx = new Map(ranked.map((x) => [keyOf(x), x]));
  hero(feed, ranked, now);
  tabs(feed);
  picks(ranked);
  desks(ranked);
  // 강남·서초: 관심 분야 안의 것 + 특강·네트워킹·커리어(배우고 사람을 만나는 자리). 공연·체험은 기타로
  const lifeItems = ranked.filter((x) => LIFE.has(x.zone) && (x.s.d.length || ['특강·배움', '네트워킹', '커리어'].includes(x.type)) && (x.image || x.when || x.period?.end) && x.s.dl)
    .sort((a, b) => a.s.dl.left - b.s.dl.left).slice(0, 12);
  rail($('#b4Life'), { id: 'b4LifeH', kicker: '같은 생활권', title: '강남·서초에서 열리는 것', sub: `코엑스·별마당·구청·도서관 ${lifeItems.length}건 · 날짜 순`, items: lifeItems });
  const list = rankItems(feed.filter(pass(S.filter)), { now, seen, sort: S.sort });
  $('#b4AllH').textContent = S.filter === 'etc' ? '기타 기회' : S.filter === 'all' ? '관심 분야의 모든 기회' : `${fLabel(S.filter)} 기회`;
  $('#b4AllN').textContent = `${list.length}건${S.filter === 'all' ? ' · 부동산·AI·정책·청년' : ''}`;
  const lst = $('#bfList');
  lst.innerHTML = grouped(list, S.limit) || `<li class="b4empty">${S.filter === 'star' ? '관심 표시한 기회가 없습니다. 목록의 ☆을 눌러 모아 두세요.' : '이 분류에 지금 열린 기회가 없습니다.'}</li>`;
  if (S.anim) { lst.classList.remove('swap'); void lst.offsetWidth; lst.classList.add('swap'); S.anim = false; }
  const more = $('#b4More'); more.hidden = list.length <= S.limit; more.textContent = `${list.length - S.limit}건 더 보기`;
  // 기타: 관심 분야 밖은 접어 둔다(열면 보임). 기타 탭을 보는 중이면 중복이라 숨긴다
  const etc = ranked.filter((x) => x.s.grade === 'etc');
  const ee = $('#b4Etc');
  ee.hidden = !etc.length || S.filter === 'etc';
  $('#b4EtcN').textContent = `${etc.length}건`;
  $('#b4EtcT').textContent = [...new Set(etc.map((x) => x.type).filter(Boolean))].slice(0, 4).join(' · ');
  if (ee.open) $('#b4EtcL').innerHTML = etc.slice(0, 40).map(row).join('');
  party(d, ranked); policies(d);
  const ok = d.sources.filter((s) => s.ok).length;
  const at = KT.format(new Date(d.generatedAt));
  const pg = S.prog;
  const lead = S.fresh ? `<span class="sdot wait"></span><span>${pg?.total ? `게시판 <b>${pg.n}/${pg.total}</b>곳 읽음` : `게시판 ${d.sources.length}곳 지금 읽는 중`} <b id="b4Sec">${Math.round((Date.now() - S.fresh) / 1000)}초</b></span><span class="st-x">${pg?.n ? '도착하는 대로 채우는 중' : `${at} 자료 표시 중`}</span><em class="b4-bar${pg?.total ? ' is-real' : ''}" aria-hidden="true"><i${pg?.total ? ` style="width:${Math.max(4, Math.round((pg.n / pg.total) * 100))}%"` : ''}></i></em>`
    : S.cached ? `<span class="sdot wait"></span><span>저장된 화면 · ${at} 기준</span>`
    : `<span class="sdot ${ok === d.sources.length ? 'ok' : 'warn'}"></span><span>${at} 최신</span><span class="st-x">게시판 ${ok}/${d.sources.length}곳 정상</span><span class="st-l">들어올 때·2분마다 다시 읽음</span>`;
  $('#bfStatus').innerHTML = `${lead}<button type="button" id="bfRefresh" class="rf"${S.loading ? ' disabled' : ''}>${S.loading || S.cached ? '확인 중' : '지금 확인'}</button>`;
  $('#b4SrcN').textContent = `${ok}/${d.sources.length}`;
  $('#bfSrc').innerHTML = d.sources.map((s) => `<li class="${s.ok ? 'ok' : 'bad'}"><a href="${esc(s.home || s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a><span>${s.ok ? `${s.found}건` : `읽기 실패${s.error ? ` · ${esc(s.error)}` : ''}`}</span></li>`).join('');
  openWanted(!S.loading && !S.cached);
  document.title = `${fresh.size ? `(${fresh.size}) ` : ''}데일리 브리핑 — 강남·서초 기회 추적 · 국정 상황판`;
}

// 들어올 때마다 최신으로: 저장된 화면 → 엣지 보관분(빠름) → 45초보다 오래됐으면 게시판을 지금 다시 읽는다.
// 다시 읽을 때는 스트리밍(NDJSON): 게시판 하나를 다 읽을 때마다 그 줄이 도착해 화면에 곧바로 섞인다 → 23곳을 다 기다리지 않는다
const FRESH_MS = 45 * 1000;
const API = '/api/opportunities?days=30';
const getJSON = (u, cache) => fetch(u, { cache }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`응답 ${r.status}`))));
// 공유 주소로 들어오면(#o=<id>) 자료가 오는 대로 그 공고의 시트를 연다
let wantId = (location.hash.match(/^#o=([0-9a-z]{1,8})$/) || [])[1] || null;
function openWanted(final) {
  if (!wantId || !S.idx) return;
  const x = [...S.idx.values()].find((v) => v.id === wantId);
  if (x) { wantId = null; history.replaceState(history.state, '', location.pathname + location.search); openSheet(x); }
  else if (final) { wantId = null; toast('그 공고는 마감됐거나 게시판에서 내려갔습니다'); }
}
function accept(d) {
  const before = S.data && !S.cached ? new Set((S.base || S.data.feed || S.data.items).map(keyOf)) : null;
  S.data = d; S.err = null; S.cached = false; S.base = null;
  store.set(CACHE, { generatedAt: d.generatedAt, sources: d.sources, feed: d.feed, party: (d.party || []).filter((x) => x.kind === 'news').slice(0, 8), policies: (d.policies || []).slice(0, 6) });
  // 새 공고: 처음 방문이면 기준이 없으므로 표시하지 않는다. 이후엔 지난 방문·이번 화면 목록과 비교
  const base = before || seen; let n = 0;
  if (base.size) for (const x of d.feed || d.items) if (!base.has(keyOf(x)) && !seen.has(keyOf(x)) && !fresh.has(keyOf(x))) { fresh.add(keyOf(x)); n++; }
  return n;
}
let tick = null, raf = 0;
const soon = () => { if (!raf) raf = setTimeout(() => { raf = 0; render(); }, 180); };   // 줄이 몰려 와도 0.18초에 한 번만 다시 그린다
function freshStart() {
  S.fresh = Date.now(); S.prog = null; render();
  clearInterval(tick);
  tick = setInterval(() => { const el = $('#b4Sec'); if (el) el.textContent = `${Math.round((Date.now() - S.fresh) / 1000)}초`; }, 1000);
}
const norm = (t) => String(t || '').replace(/[\s\[\]()「」『』<>〈〉·,.!?~\-–—'"]/g, '');
// 도착한 게시판 한 곳의 결과를 지금 화면 자료에 섞는다: 그 게시판의 옛 항목을 빼고 새 항목을 넣는다(제목이 같은 건 하나만)
function mergeSource(src, items) {
  const d = S.data || { sources: [], feed: [], party: [], policies: [] };
  S.base ??= (d.feed || []).slice();
  const feed = (d.feed || []).filter((x) => x.source !== src.id);
  const have = new Set(feed.map((x) => norm(x.title)));
  for (const x of items) if (!have.has(norm(x.title))) { feed.push(x); have.add(norm(x.title)); }
  const sources = (d.sources || []).some((s) => s.id === src.id) ? d.sources.map((s) => (s.id === src.id ? src : s)) : [...(d.sources || []), src];
  S.data = { ...d, feed, sources }; S.cached = false;
}
async function streamFresh() {
  const r = await fetch(`${API}&stream=1&fresh=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok || !r.body?.getReader) throw new Error(`응답 ${r.status}`);
  const rd = r.body.getReader(), dec = new TextDecoder();
  let buf = '', done = null;
  for (;;) {
    const { value, done: end } = await rd.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      const m = JSON.parse(line);
      if (m.t === 'start') { S.prog = { n: 0, total: m.total }; soon(); }
      else if (m.t === 'src') { S.prog = { n: m.n, total: m.total }; mergeSource(m.source, m.feed || []); soon(); }
      else if (m.t === 'done') { const { t, ...body } = m; done = body; }
    }
    if (end) break;
  }
  if (!done) throw new Error('응답이 끊겼습니다');
  return done;
}
async function load(force = false) {
  if (S.loading) return;
  S.loading = true; S.fresh = 0;
  let wasFresh = false, added = 0;
  try {
    if (!force) {
      const pre = window.__b4; window.__b4 = null;   // 머리에서 먼저 보낸 요청이 있으면 그것을 쓴다
      try { accept(pre ? await pre : await getJSON(API, 'no-cache')); } catch (e) { S.err = e.message; }
      if (S.data && !S.cached && Date.now() - Date.parse(S.data.generatedAt) <= FRESH_MS) return;
      render();
    }
    wasFresh = true; freshStart();
    let body;
    try { body = await streamFresh(); } catch { S.base && (S.data = { ...S.data, feed: S.base }); S.base = null; body = await getJSON(`${API}&fresh=${Math.floor(Date.now() / 60000)}`, 'no-store'); }
    added = accept(body);
  } catch (e) { if (!S.data || S.cached) S.err = e.message; else if (wasFresh) toast('최신 자료를 읽지 못해 직전 자료를 보여 줍니다'); }
  finally {
    S.loading = false; S.fresh = 0; S.prog = null; clearInterval(tick); clearTimeout(raf); raf = 0; render();
    if (wasFresh && S.data && !S.err) toast(added ? `최신으로 갱신 · 새 공고 ${added}건` : '최신으로 갱신했습니다');
  }
}
addEventListener('pagehide', () => { if (S.data) store.set('bf2-seen', [...new Set([...seen, ...(S.data.feed || S.data.items).map(keyOf)])].slice(-900)); });

document.addEventListener('click', (e) => {
  const f = e.target.closest('[data-f]');
  if (f) { S.filter = f.dataset.f; S.limit = 20; S.anim = true; store.set('b4-filter', S.filter); render(); if (f.hasAttribute('data-go')) $('#b4AllH')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); $(`#b4Filter [data-f="${CSS.escape(S.filter)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); return; }
  const so = e.target.closest('[data-s]');
  if (so) { S.sort = so.dataset.s; S.anim = true; render(); return; }
  const op = e.target.closest('a[data-open]');
  if (op && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
    const x = S.idx?.get(op.dataset.open);
    if (x) { e.preventDefault(); openSheet(x); return; }
  }
  const st = e.target.closest('[data-st]');
  if (st) { S.filter = st.dataset.st; S.limit = 20; S.anim = true; store.set('b4-filter', S.filter); render(); $('#b4AllH')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
  if (e.target.closest('#bfRefresh')) { load(true); return; }
  if (e.target.closest('#b4More')) { S.limit += 20; render(); return; }
  const star = e.target.closest('[data-star]');
  if (star) {
    const k = star.closest('[data-k]').dataset.k;
    toggleStar(k);
  }
});
setInterval(() => { if (!document.hidden) load(); }, 2 * 60 * 1000);
document.addEventListener('toggle', (e) => { if (e.target.id === 'b4Etc' && e.target.open) render(); }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.data && Date.now() - Date.parse(S.data.generatedAt) > FRESH_MS) load(); });
addEventListener('pageshow', (e) => { if (e.persisted) load(); });   // 뒤로 가기로 돌아와도 다시 읽는다

/* ── 자세히 보기(아래에서 올라오는 시트) ── */
const PART = [
  ['focus', (x) => `관심 분야 · ${x.s.d.map((k) => DOMAIN_LABEL[k]).join('·')}`],
  ['lever', (x) => `지렛대 · ${x.group === '정당' && x.kind !== 'news' ? `당 ${x.type}` : x.type || '기타'}`],
  ['zone', (x) => `생활권 · ${x.zone || '—'}`],
  ['fit', (x) => `대상 · ${x.fit || '—'}`],
  ['urgent', () => '마감 임박'],
  ['fresh', () => '막 올라온 글'],
  ['isNew', () => '처음 보는 공고'],
  ['free', () => '무료'],
];
const range = (p) => (!p?.start ? '' : p.end && p.end !== p.start ? `${md(p.start)}(${wd(p.start)}) – ${md(p.end)}(${wd(p.end)})` : `${md(p.start)}(${wd(p.start)})`);
function toggleStar(k) {
  stars.has(k) ? stars.delete(k) : stars.add(k); store.set('bf2-star', [...stars]);
  for (const b of document.querySelectorAll('[data-k] [data-star], [data-sheet-star]')) {
    const kk = b.dataset.sheetStar ?? b.closest('[data-k]')?.dataset.k;
    if (kk !== k) continue;
    b.setAttribute('aria-pressed', stars.has(k));
    if (b.matches('[data-sheet-star]')) b.querySelector('b').textContent = stars.has(k) ? '★' : '☆'; else b.textContent = stars.has(k) ? '★' : '☆';
  }
  if (S.filter === 'star' && !$('#b4Sheet')?.open) render(); else tabs(S.data?.feed || []);
}
function toast(msg) {
  let t = $('#b4Toast');
  if (!t) { t = document.createElement('p'); t.id = 'b4Toast'; t.className = 'b4-toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200);
}
const ymd = (d) => d.replaceAll('-', '');
const nextDay = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
function ics(x) {
  const ap = x.s.dl?.kind === 'apply';
  const a = ap ? x.period.end : x.when?.start, b = ap ? x.period.end : x.when?.end || x.when?.start;
  if (!a) return;
  const t = (v) => String(v).replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gukjeong//brief//KO', 'BEGIN:VEVENT',
    `UID:${ymd(a)}-${Math.abs([...keyOf(x)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7))}@gukjeong`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${ymd(a)}`, `DTEND;VALUE=DATE:${ymd(nextDay(b))}`,
    `SUMMARY:${t(`${ap ? '[신청 마감] ' : ''}${x.title}`)}`, x.place ? `LOCATION:${t(x.place)}` : '', `URL:${x.url}`, `DESCRIPTION:${t(`${x.org || x.sourceName}\n${x.url}`)}`,
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const u = URL.createObjectURL(new Blob([body], { type: 'text/calendar;charset=utf-8' }));
  const l = Object.assign(document.createElement('a'), { href: u, download: `${x.title.slice(0, 40).replace(/[\\/:*?"<>|]/g, '')}.ics` });
  document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
// 공유: 우리 주소(/o/<id>)로 보내면 카카오톡·메시지 미리보기에 포스터·마감·요지가 뜬다. 본문에는 읽기 쉬운 요약을 함께
const shareUrl = (x) => (x.id ? `${location.origin}/o/${x.id}` : x.url);
function shareText(x) {
  const dl = x.s?.dl, lines = [];
  const head = dl ? (dl.kind === 'apply' ? `[${ddayLabel(dl)}] ` : '') : '';
  lines.push(`${head}${x.title}`);
  const when = x.period?.end ? `신청 ~${md(x.period.end)}(${wd(x.period.end)})` : x.when?.start ? `일시 ${range(x.when)}` : '';
  const meta = [when, x.place, x.org || x.sourceName].filter(Boolean).join(' · ');
  if (meta) lines.push(meta);
  const g = gistOf(x); if (g) lines.push(`· ${g}`);
  for (const [k, v] of (x.points || []).filter(([k]) => k !== '무엇').slice(0, 2)) lines.push(`· ${k}: ${v}`);
  return lines.join('\n');
}
async function share(x) {
  const url = shareUrl(x), text = shareText(x);
  try {
    if (navigator.share) { await navigator.share({ title: x.title, text, url }); return; }
    await navigator.clipboard.writeText(`${text}\n${url}`); toast('요약과 링크를 복사했습니다');
  } catch (e) { if (e?.name !== 'AbortError') toast('공유하지 못했습니다'); }
}
function sheetEl() {
  let d = $('#b4Sheet');
  if (d) return d;
  d = document.createElement('dialog'); d.id = 'b4Sheet'; d.className = 'b4-dlg'; d.setAttribute('aria-labelledby', 'b4SheetT');
  document.body.append(d);
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-x]')) { closeSheet(); return; }
    const x = d._x; if (!x) return;
    if (e.target.closest('[data-sheet-star]')) toggleStar(keyOf(x));
    else if (e.target.closest('[data-ics]')) ics(x);
    else if (e.target.closest('[data-share]')) share(x);
  });
  d.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(); });
  // 손잡이·머리에서 아래로 끌면 닫힌다(내용이 맨 위일 때만)
  let y0 = null, dy = 0;
  d.addEventListener('touchstart', (e) => { const p = $('.b4-pn', d); if (p.scrollTop > 0 && !e.target.closest('.b4-grip')) return; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
  d.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 0) { const p = $('.b4-pn', d); p.style.transition = 'none'; p.style.transform = `translateY(${dy}px)`; } }, { passive: true });
  d.addEventListener('touchend', () => { if (y0 == null) return; const p = $('.b4-pn', d); p.style.transition = ''; p.style.transform = ''; if (dy > 90) closeSheet(); y0 = null; });
  return d;
}
// 한눈에: 공고문에서 추린 요지 + 무엇·인원·혜택·활동·신청·발표(적힌 것만)
function summaryBlock(x) {
  const g = gistOf(x), pts = (x.points || []).filter(([k, v]) => !(k === '무엇' && v === g));
  if (!g && !pts.length) return '';
  return `<section class="b4-sum" aria-label="한눈에 보기"><h3>한눈에</h3>${g ? `<p>${esc(g)}</p>` : ''}${pts.length ? `<ul>${pts.map(([k, v]) => `<li><b>${esc(k)}</b><span>${esc(v)}</span></li>`).join('')}</ul>` : ''}<small>공고문에 적힌 항목만 추렸습니다</small></section>`;
}
function openSheet(x) {
  const d = sheetEl(), k = keyOf(x), s = x.s, dl = s.dl;
  d._x = x;
  const facts = [
    ['신청 기간', range(x.period)],
    ['일시', range(x.when)],
    ['장소', x.place],
    ['대상', x.target],
    ['비용', x.fee || (x.free ? '무료' : '')],
    ['게시', x.date ? `${md(x.date)}(${wd(x.date)})${s.age === 0 ? ' · 오늘' : s.age === 1 ? ' · 어제' : ''}` : ''],
    ['주최', x.org],
    ['출처', `${x.sourceName}${x.also?.length ? ` 외 ${x.also.length}곳` : ''}`],
  ].filter(([, v]) => v);
  const parts = PART.filter(([id]) => s.parts[id]).map(([id, l]) => `<li><span>${esc(l(x))}</span><b class="${s.parts[id] < 0 ? 'neg' : ''}">${s.parts[id] > 0 ? '+' : '−'}${Math.abs(s.parts[id])}</b></li>`).join('');
  const dlTxt = dl ? (dl.kind === 'apply' ? `신청 마감 ${md(dl.date)}(${wd(dl.date)})` : dl.kind === 'start' ? `${md(dl.date)}(${wd(dl.date)}) 시작` : `${md(dl.date)}까지 진행`) : '';
  d.innerHTML = `<div class="b4-pn" role="document">
    <div class="b4-grip" aria-hidden="true"><i></i></div>
    <button type="button" class="b4-x" data-x aria-label="닫기">✕</button>
    ${x.image ? `<figure class="b4-fig"><img src="${esc(x.image)}" alt="" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></figure>` : ''}
    <div class="b4-sb">
      <p class="b4-skk">${[...(x.s.d || []).map((k) => DOMAIN_LABEL[k]), x.type, x.zone && x.zone !== '타 자치구' ? x.zone : '', x.fit === '청년' && !x.s.d?.includes('youth') ? '청년' : ''].filter(Boolean).map(esc).join('<i>·</i>')}</p>
      <h2 id="b4SheetT">${esc(x.title)}</h2>
      ${dl ? `<p class="b4-sdl">${pill(x)}<span>${esc(dlTxt)}</span></p>` : ''}
      ${summaryBlock(x)}
      ${facts.length ? `<dl class="b4-facts">${facts.map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      <section class="b4-score" aria-label="점수">
        <header><h3>왜 이 기회인가</h3><p><b>${s.total}</b>점${s.grade !== 'normal' ? ` · <em class="g-${s.grade}">${GRADE[s.grade]}</em>` : ''}</p></header>
        ${parts ? `<ul>${parts}</ul>` : '<p class="b4-s0">점수를 더한 항목이 없습니다.</p>'}
      </section>
    </div>
    <div class="b4-act">
      <a class="b4-go" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">원문에서 ${dl?.kind === 'apply' ? '신청하기' : '자세히 보기'}<span aria-hidden="true">↗</span></a>
      <div class="b4-act2">
        <button type="button" data-sheet-star="${esc(k)}" aria-pressed="${stars.has(k)}"><b>${stars.has(k) ? '★' : '☆'}</b>관심</button>
        ${dl ? '<button type="button" data-ics><b>＋</b>일정 추가</button>' : ''}
        <button type="button" data-share><b>↗</b>공유</button>
      </div>
    </div>
  </div>`;
  if (!d.open) {
    d.showModal(); document.documentElement.classList.add('b4-lock');
    if (history.state?.b4sheet !== 1) history.pushState({ ...(history.state || {}), b4sheet: 1 }, '');
  }
  $('.b4-pn', d).scrollTop = 0;
  $('.b4-go', d).focus({ preventScroll: true });
}
function closeSheet(fromPop = false) {
  const d = $('#b4Sheet');
  if (!d?.open || d.classList.contains('out')) return;
  const done = () => { d.classList.remove('out'); d.close(); document.documentElement.classList.remove('b4-lock'); if (S.filter === 'star') render(); };
  if (!fromPop && history.state?.b4sheet === 1) history.back();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
  d.classList.add('out'); setTimeout(done, 220);
}
addEventListener('popstate', () => closeSheet(true));

/* 모듈 페이지 공통: 테마 · 전체 메뉴 */
(function shell() {
  const btn = $('#themeBtn');
  const label = () => { const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'; if (btn) btn.textContent = dark ? '밝게' : '어둡게'; return dark; };
  const toggle = () => { const next = label() ? 'light' : 'dark'; document.documentElement.dataset.theme = next; try { localStorage.setItem('theme', next); } catch { /* 저장 불가 */ } label(); };
  btn?.addEventListener('click', toggle); label();
  const sh = $('#moreSheet');
  $('#moreBtn')?.addEventListener('click', () => sh?.showModal());
  sh?.addEventListener('click', (e) => { if (e.target === sh || e.target.closest('[data-close-sheet]')) sh.close(); });
  $('#sheetRefresh')?.addEventListener('click', () => location.reload());
  $('#sheetTheme')?.addEventListener('click', toggle);
})();

// 분류 탭은 사이트 머리(상단 막대 + 보기 메뉴) 바로 아래에 붙는다 — 두 막대의 실제 높이를 재서
function stickTop() {
  const h = [...document.querySelectorAll('.bar, .views')].filter((el) => getComputedStyle(el).position === 'sticky' && el.offsetParent !== null)
    .reduce((m, el) => Math.max(m, el.getBoundingClientRect().height + (parseFloat(getComputedStyle(el).top) || 0)), 0);
  $('.b4')?.style.setProperty('--b4-top', `${Math.round(h)}px`);
}
addEventListener('resize', stickTop, { passive: true });
stickTop();
render();
load();
addEventListener('hashchange', () => { const m = location.hash.match(/^#o=([0-9a-z]{1,8})$/); if (m) { wantId = m[1]; openWanted(true); } });
