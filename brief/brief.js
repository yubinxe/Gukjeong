// 국정 상황판 · 브리핑 — 강남·서초 생활권과 당·서울·중앙의 기회를 한 화면에 (의존성 0). 자료: /api/opportunities (서울 리전)
import { keyOf, rankItems, reasons, ddayLabel, ageDays, kstDay, LIFE, GRADE } from './lib.mjs?v=2';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
const KD = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' });
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
};
const S = { filter: store.get('b4-filter', 'all'), sort: 'score', data: null, err: null, loading: false, limit: 20 };
const seen = new Set(store.get('bf2-seen', []));     // 지난 방문까지 본 공고
const stars = new Set(store.get('bf2-star', []));
const fresh = new Set();                              // 이번 방문에서 새로 나타난 공고

/* ── 작은 부품 ── */
const md = (d) => (d ? `${+d.slice(5, 7)}.${+d.slice(8, 10)}` : '');
const wd = (d) => WD[new Date(`${d}T00:00:00Z`).getUTCDay()];
const link = (x, inner, cls = '') => `<a class="${cls}" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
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
  const bits = [];
  bits.push(esc(x.org || x.sourceName));
  if (x.place) bits.push(esc(x.place));
  if (x.period?.end) bits.push(`신청 ~${md(x.period.end)}`);
  else if (x.when?.start) bits.push(x.when.end && x.when.end !== x.when.start ? `${md(x.when.start)}–${md(x.when.end)}` : `${md(x.when.start)}(${wd(x.when.start)})`);
  else if (x.date) { const a = ageDays(x.date, Date.now()); bits.push(a === 0 ? '오늘 게시' : a === 1 ? '어제 게시' : `${md(x.date)} 게시`); }
  return bits.join('<i>·</i>');
}
const chips = (x) => reasons(x, x.s).map((r) => `<em>${esc(r)}</em>`).join('');

/* ── 분류 탭 ── */
const FILTERS = [
  ['all', '전체', () => true],
  ['life', '강남·서초', (x) => LIFE.has(x.zone)],
  ['youth', '청년', (x) => x.fit === '청년' || x.group === '청년'],
  ['party', '당', (x) => x.group === '정당'],
  ['참여·위촉', '참여·위촉', (x) => x.type === '참여·위촉'],
  ['특강·배움', '특강·배움', (x) => x.type === '특강·배움'],
  ['네트워킹', '네트워킹', (x) => x.type === '네트워킹'],
  ['커리어', '커리어', (x) => x.type === '커리어'],
  ['지원·혜택', '지원·혜택', (x) => x.type === '지원·혜택'],
  ['star', '★ 관심', (x) => stars.has(keyOf(x))],
];
const pass = (id) => (FILTERS.find((f) => f[0] === id) || FILTERS[0])[2];
function tabs(feed) {
  const el = $('#b4Filter');
  el.innerHTML = FILTERS.map(([id, label, fn]) => {
    const n = feed.filter(fn).length;
    if (!n && id !== 'all' && id !== S.filter) return '';
    return `<button type="button" role="radio" aria-checked="${S.filter === id}" data-f="${esc(id)}">${esc(label)}<span>${n}</span></button>`;
  }).join('');
  $('#b4Sort').innerHTML = [['score', '추천순'], ['deadline', '마감순'], ['date', '최신순']]
    .map(([v, l]) => `<button type="button" role="radio" aria-checked="${S.sort === v}" data-s="${v}">${l}</button>`).join('');
}

/* ── 요약 ── */
function hero(feed, ranked, now) {
  const soon = ranked.filter((x) => x.s.dl?.kind === 'apply' && x.s.dl.left <= 3).length;
  const life = feed.filter((x) => LIFE.has(x.zone)).length;
  const top = ranked.filter((x) => x.s.grade === 'top').length;
  $('#b4Date').textContent = `브리핑 · ${KD.format(new Date(now))}`;
  $('#b4Total').textContent = feed.length;
  $('#b4Stats').innerHTML = [
    ['life', life, '강남·서초 생활권'],
    ['soon', soon, '사흘 안 마감'],
    ['top', top, '최우선'],
    ['new', fresh.size, '지난 방문 뒤 새로'],
  ].map(([id, n, l]) => `<button type="button" class="b4st" data-st="${id}"><b>${n}</b><span>${l}</span></button>`).join('');
}

/* ── 먼저 잡을 것 ── */
function picks(ranked) {
  const el = $('#b4Picks');
  const top = ranked.filter((x) => x.s.grade !== 'normal').slice(0, 3);
  if (!top.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<header class="b4-sh"><h3 id="b4PicksH">먼저 잡을 기회</h3><span>점수 높은 순 3건</span></header>
    <ol>${top.map((x, i) => `<li>${link(x, `
      <span class="pnum">${i + 1}</span>
      ${thumb(x, 'th th-lg')}
      <span class="bd"><span class="ti">${esc(x.title)}</span><span class="me">${metaLine(x)}</span><span class="why">${chips(x)}</span></span>
      ${pill(x)}`, 'pick')}</li>`).join('')}</ol>`;
}

/* ── 가로로 넘기는 사진 카드(강남·서초 / 청년 마감 임박) ── */
function rail(el, { id, kicker, title, sub, items, more }) {
  if (!items.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<header class="b4-sh"><div><p class="kk">${esc(kicker)}</p><h3 id="${id}">${esc(title)}</h3></div><span>${sub}</span></header>
    <div class="rail-wrap"><ol class="rail" tabindex="0" aria-label="${esc(title)}">${items.map((x, i) => {
      const d = x.s.dl?.kind === 'apply' ? x.period.end : x.when?.start && x.when.start >= kstDay(Date.now()) ? x.when.start : x.when?.end || x.period?.end || null;
      return `<li>${link(x, `
        <span class="cph${x.image ? '' : ' none'}">${x.image ? `<img src="${esc(x.image)}" alt="" loading="${i < 4 ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('none');this.remove()">` : ''}<span class="cph-org">${esc(x.org || x.sourceName)}</span>
          ${d ? `<span class="cal"><b>${md(d)}</b><small>${x.s.dl?.kind === 'apply' ? '마감' : wd(d)}</small></span>` : ''}</span>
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

/* ── 그리기 ── */
function render() {
  const d = S.data, now = Date.now();
  if (!d) {
    $('#bfList').innerHTML = S.err ? `<li class="b4empty">게시판을 불러오지 못했습니다(${esc(S.err)}). 잠시 뒤 다시 확인합니다.</li>` : '<li class="b4empty"><span class="sk"></span><span class="sk"></span><span class="sk"></span></li>';
    return;
  }
  const feed = d.feed || d.items || [];
  const ranked = rankItems(feed, { now, seen });
  hero(feed, ranked, now);
  tabs(feed);
  picks(ranked);
  const lifeItems = rankItems(feed.filter((x) => LIFE.has(x.zone) && (x.image || x.when || x.period?.end)), { now, sort: 'deadline' }).filter((x) => x.s.dl).slice(0, 14);
  rail($('#b4Life'), { id: 'b4LifeH', kicker: '같은 생활권', title: '강남·서초에서 열리는 것', sub: `코엑스·별마당도서관·도서관·구청 ${lifeItems.length}건 · 날짜 순`, items: lifeItems });
  const youthItems = rankItems(feed.filter((x) => x.kind === 'youth'), { now, sort: 'deadline' }).filter((x) => x.s.dl?.kind === 'apply').slice(0, 12);
  rail($('#b4Youth'), { id: 'b4YouthH', kicker: '청년 · 서울', title: '마감 가까운 청년 지원사업', sub: `서울청년포털 모집중 ${feed.filter((x) => x.kind === 'youth').length}건`, items: youthItems,
    more: '<a class="b4-ext" href="https://youth.seoul.go.kr/infoData/sprtInfo/list.do?key=2309150001" target="_blank" rel="noopener noreferrer">서울청년포털에서 전체 보기 ↗</a>' });
  const list = rankItems(feed.filter(pass(S.filter)), { now, seen, sort: S.sort });
  $('#b4AllN').textContent = `${list.length}건${S.filter !== 'all' ? ` · ${(FILTERS.find((f) => f[0] === S.filter) || FILTERS[0])[1]}` : ''}`;
  $('#bfList').innerHTML = list.slice(0, S.limit).map(row).join('') || `<li class="b4empty">${S.filter === 'star' ? '관심 표시한 기회가 없습니다. 목록의 ☆을 눌러 모아 두세요.' : '이 분류에 지금 열린 기회가 없습니다.'}</li>`;
  const more = $('#b4More'); more.hidden = list.length <= S.limit; more.textContent = `${list.length - S.limit}건 더 보기`;
  party(d, ranked); policies(d);
  const ok = d.sources.filter((s) => s.ok).length;
  $('#bfStatus').innerHTML = `<span class="sdot ${ok === d.sources.length ? 'ok' : 'warn'}"></span>${KT.format(new Date(d.generatedAt))} 확인 · 게시판 ${d.sources.length}곳 중 ${ok}곳 정상 · 10분마다 자동 갱신<button type="button" id="bfRefresh" class="rf"${S.loading ? ' disabled' : ''}>지금 확인</button>`;
  $('#b4SrcN').textContent = `${ok}/${d.sources.length}`;
  $('#bfSrc').innerHTML = d.sources.map((s) => `<li class="${s.ok ? 'ok' : 'bad'}"><a href="${esc(s.home || s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a><span>${s.ok ? `${s.found}건` : `읽기 실패${s.error ? ` · ${esc(s.error)}` : ''}`}</span></li>`).join('');
  document.title = `${fresh.size ? `(${fresh.size}) ` : ''}브리핑 — 강남·서초 기회 추적 · 국정 상황판`;
}

async function load(force = false) {
  if (S.loading) return;
  S.loading = true; const b = $('#bfRefresh'); if (b) b.disabled = true;
  try {
    const r = await fetch(`/api/opportunities?days=30${force ? `&t=${Math.floor(Date.now() / 60000)}` : ''}`, { cache: force ? 'no-store' : 'no-cache' });
    if (!r.ok) throw new Error(`응답 ${r.status}`);
    const d = await r.json();
    const before = S.data ? new Set((S.data.feed || S.data.items).map(keyOf)) : null;
    S.data = d; S.err = null;
    // 새 공고: 처음 방문이면 기준이 없으므로 표시하지 않는다. 이후엔 지난 방문·이번 화면 목록과 비교
    const base = before || seen;
    if (base.size) for (const x of d.feed || d.items) if (!base.has(keyOf(x)) && !seen.has(keyOf(x))) fresh.add(keyOf(x));
  } catch (e) { S.err = e.message; } finally { S.loading = false; }
  render();
}
addEventListener('pagehide', () => { if (S.data) store.set('bf2-seen', [...new Set([...seen, ...(S.data.feed || S.data.items).map(keyOf)])].slice(-900)); });

document.addEventListener('click', (e) => {
  const f = e.target.closest('[data-f]');
  if (f) { S.filter = f.dataset.f; S.limit = 20; store.set('b4-filter', S.filter); render(); return; }
  const so = e.target.closest('[data-s]');
  if (so) { S.sort = so.dataset.s; render(); return; }
  const st = e.target.closest('[data-st]');
  if (st) {
    const v = st.dataset.st;
    if (v === 'life') S.filter = 'life';
    else if (v === 'soon') { S.filter = 'all'; S.sort = 'deadline'; }
    else if (v === 'top') { S.filter = 'all'; S.sort = 'score'; }
    else if (v === 'new') { S.filter = 'all'; S.sort = 'date'; }
    render(); $('#b4AllH')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    return;
  }
  if (e.target.closest('#bfRefresh')) { load(true); return; }
  if (e.target.closest('#b4More')) { S.limit += 20; render(); return; }
  const star = e.target.closest('[data-star]');
  if (star) {
    const k = star.closest('[data-k]').dataset.k;
    stars.has(k) ? stars.delete(k) : stars.add(k); store.set('bf2-star', [...stars]); render();
  }
});
setInterval(() => { if (!document.hidden) load(); }, 10 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.data && Date.now() - Date.parse(S.data.generatedAt) > 12 * 60 * 1000) load(); });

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
