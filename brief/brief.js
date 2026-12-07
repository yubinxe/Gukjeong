// 국정 상황판 · 데일리 브리핑 — 실시간 기회 추적 (의존성 0). 자료: /api/opportunities (서울 리전, CDN 20분)
import { GROUPS, GRADE, keyOf, rankItems, newSince, ageDays } from './lib.mjs?v=1';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
};
const S = { group: 'all', days: 14, sort: 'score', starOnly: false, data: null, err: null, loading: false };
let seen = new Set(store.get('bf2-seen', []));      // 지난 방문까지 본 공고
const stars = new Set(store.get('bf2-star', []));
const done = new Set(store.get('bf2-done', []));
let freshKeys = new Set();                           // 이번 방문에서 새로 나타난 공고

/* ── 기관 표지: 각 게시판 사이트의 대표 이미지(og:image). 못 불러오면 머리글자 ── */
const srcBy = () => new Map((S.data?.sources || []).map((s) => [s.id, s]));
const INITIAL = { 정당: '민', 서초: '서', 서울: '울', 중앙: '정', 청년: '청', 자격: '자' };
function avatar(id, cls = '') {
  const s = srcBy().get(id) || {};
  const ini = esc((s.name || '').replace(/^(더불어민주당|서울특별시|서울청년포털|서초구청|서초구의회|서울시)\s*/, '').slice(0, 1) || INITIAL[s.group] || '·');
  return `<span class="av ${cls}" aria-hidden="true"><b>${ini}</b>${s.image ? `<img src="${esc(s.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
const kday = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
function dday(end, now) {
  if (!end) return null;
  const n = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${kday(now)}T00:00:00Z`)) / 864e5);
  return n < 0 ? null : n === 0 ? '오늘 마감' : `D-${n}`;
}
const org = (t) => (t.includes(' <') ? t.split(' <')[0] : t.split(' ').slice(0, 2).join(' ')).slice(0, 18);
const md = (d) => (d ? d.slice(5).replace('-', '.') : '');
const SHORT = { 'minjoo-notice': '공지', 'minjoo-press': '보도자료', 'minjoo-briefing': '논평·브리핑', 'minjoo-seoul': '서울시당', idp: '민주연구원' };

/* ── 더불어민주당: 당에서 잡을 기회 + 최근 당 소식 ── */
function renderParty(d, now) {
  const el = $('#bfParty'); if (!el) return;
  const party = d.party || [];
  const seenK = new Set();
  const opp = [...party.filter((x) => x.kind === 'opportunity'), ...d.items.filter((x) => x.group === '정당')]
    .filter((x) => { const k = keyOf(x); if (seenK.has(k)) return false; seenK.add(k); return true; })
    .sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 8);
  const news = party.filter((x) => x.kind === 'news').slice(0, Math.max(5, Math.min(8, opp.length * 2 + 2)));
  const ok = d.sources.filter((s) => s.group === '정당' && s.ok).length, all = d.sources.filter((s) => s.group === '정당').length;
  el.innerHTML = `
    <header class="pa-h">
      ${avatar('minjoo-notice', 'av-lg')}
      <div><p class="pa-k">정당 · 더불어민주당</p><h3 id="bfPartyH">당에서 잡을 기회</h3>
      <p class="pa-s">공지·보도자료·논평·서울시당·민주연구원 ${all}곳 중 ${ok}곳 확인 · 최근 30일 모집, 최근 소식</p></div>
    </header>
    <div class="pa-cols">
      <div class="pa-opp">
        <p class="cap">참여·모집 <b>${opp.length}</b></p>
        ${opp.length ? `<ol>${opp.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><span>${esc(SHORT[x.source] || x.sourceName)} · ${when(x, now)}${x.date ? ` · ${md(x.date)}` : ''}</span></li>`).join('')}</ol>`
          : '<p class="none">최근 14일 당 게시판에 열린 모집·참여 글이 없습니다. 공지·보도자료를 계속 확인합니다.</p>'}
      </div>
      <div class="pa-news">
        <p class="cap">최근 당 소식</p>
        <ol>${news.map((x) => `<li><time>${md(x.date)}</time><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><span>${esc(SHORT[x.source] || x.sourceName)}</span></li>`).join('') || '<li class="none">불러온 소식이 없습니다.</li>'}</ol>
      </div>
    </div>`;
}

/* ── 청년: 서울청년포털 '모집중' 지원사업(사진 · 신청기간) + 서울시 청년정책 ── */
let youthAll = false;
function renderYouth(d, now) {
  const el = $('#bfYouth'); if (!el) return;
  const ys = (d.youth || []).filter((x) => !(x.period?.end && x.period.end < kday(now)));
  const pol = d.policies || [];
  const show = youthAll ? ys : ys.slice(0, 8);
  const soon = ys.filter((x) => { const t = dday(x.period?.end, now); return t && (t === '오늘 마감' || Number(t.slice(2)) <= 3); }).length;
  el.innerHTML = `
    <header class="yo-h">
      <div><p class="pa-k">청년 · 서울</p><h3 id="bfYouthH">지금 신청할 수 있는 청년 지원·참여</h3>
      <p class="pa-s">서울청년포털 모집중 ${ys.length}건${soon ? ` · 사흘 안에 마감 <b>${soon}</b>건` : ''} · 마감 가까운 순</p></div>
      <a class="yo-more" href="https://youth.seoul.go.kr/infoData/sprtInfo/list.do?key=2309150001" target="_blank" rel="noopener noreferrer">서울청년포털 ↗</a>
    </header>
    ${ys.length ? `<ol class="yo-grid">${show.map((x) => { const dd = dday(x.period?.end, now); return `<li class="yo-c">
      <a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">
        <span class="yo-ph${x.image ? '' : ' yo-ph-none'}">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('yo-ph-none');this.remove()">` : ''}<em>${esc(org(x.title))}</em><small>${esc(x.cate || '청년')}</small></span>
        <span class="yb"><span class="ym">${esc(x.cate || '청년')}${dd ? `<b class="${dd === '오늘 마감' || Number(dd.slice(2)) <= 3 ? 'hot' : ''}">${dd}</b>` : ''}</span>
        <span class="yt">${esc(x.title)}</span>
        <span class="yp">${x.period ? `신청 ${md(x.period.start)}${x.period.end ? `–${md(x.period.end)}` : ' ~'}` : '신청기간 원문 확인'}</span></span>
      </a></li>`; }).join('')}</ol>
      ${ys.length > 8 ? `<button type="button" class="bf2-btn yo-all" id="bfYouthAll">${youthAll ? '접기' : `${ys.length - 8}건 더 보기`}</button>` : ''}`
      : '<p class="none">지금 서울청년포털에서 모집중인 사업을 읽지 못했습니다.</p>'}
    ${pol.length ? `<div class="yo-pol"><p class="cap">서울시 청년정책 · 최근 등록</p><ol>${pol.map((x) => `<li><span class="chip">${esc(x.cate || '정책')}</span><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>${x.summary ? `<span class="sm">${esc(x.summary)}</span>` : ''}</li>`).join('')}</ol></div>` : ''}`;
  $('#bfYouthAll')?.addEventListener('click', () => { youthAll = !youthAll; renderYouth(S.data, Date.now()); });
}

function seg(el, items, cur, on) {
  el.innerHTML = items.map(([v, l]) => `<button type="button" role="radio" aria-checked="${String(v) === String(cur)}" data-v="${v}">${l}</button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) on(b.dataset.v); };
}
function controls() {
  const n = (g) => S.data ? S.data.items.filter((x) => g === 'all' || x.group === g).length : '';
  seg($('#bfGroup'), [['all', `전체 ${n('all')}`], ...GROUPS.map((g) => [g, `${g} ${n(g)}`])], S.group, (v) => { S.group = v; render(); });
  seg($('#bfDays'), [[3, '3일'], [7, '7일'], [14, '14일'], [30, '30일']], S.days, (v) => { S.days = Number(v); render(); });
  seg($('#bfSort'), [['score', '우선순위'], ['date', '최신']], S.sort, (v) => { S.sort = v; render(); });
}

function when(x, now) {
  const a = ageDays(x.date, now);
  return a == null ? '게시일 미확인' : a === 0 ? '오늘' : a === 1 ? '어제' : `${a}일 전`;
}
function row(x, i, now) {
  const k = keyOf(x);
  return `<li class="bf2-it g-${x.s.grade}${done.has(k) ? ' is-done' : ''}" data-k="${esc(k)}">
    <span class="no">${i + 1}</span>
    <div class="bd">
      <p class="k">${avatar(x.source)}<span class="gr gr-${x.s.grade}">${GRADE[x.s.grade]}</span><span>${esc(x.sourceName)}</span><span>${when(x, now)}${x.date ? ` · ${x.date.slice(5).replace('-', '.')}` : ''}</span>${freshKeys.has(k) ? '<span class="nw">새 공고</span>' : ''}<span class="pt" title="핵심 ${x.s.parts.role} · 게시판 ${x.s.parts.group} · 최신 ${x.s.parts.fresh} · 처음 ${x.s.parts.isNew}">${x.s.total}점</span></p>
      <a class="t" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>
    </div>
    <div class="act">
      <button type="button" class="ic" data-star aria-pressed="${stars.has(k)}" aria-label="관심 표시">${stars.has(k) ? '★' : '☆'}</button>
      <button type="button" class="ic" data-done aria-pressed="${done.has(k)}" aria-label="확인함 표시">${done.has(k) ? '확인함' : '확인'}</button>
    </div>
  </li>`;
}

function render() {
  controls();
  const d = S.data, now = Date.now();
  if (!d) {
    $('#bfList').innerHTML = S.err ? `<li class="bf2-empty">게시판 목록을 불러오지 못했습니다(${esc(S.err)}). 잠시 뒤 '지금 확인'을 눌러 주세요.</li>` : '<li class="bf2-empty">공식 게시판을 확인하는 중…</li>';
    return;
  }
  renderParty(d, now); renderYouth(d, now);
  const pool = d.items.filter((x) => (S.group === 'all' || x.group === S.group) && (ageDays(x.date, now) ?? 99) <= S.days && (!S.starOnly || stars.has(keyOf(x))));
  const ranked = rankItems(pool, { now, seen, sort: S.sort });
  $('#bfList').innerHTML = ranked.map((x, i) => row(x, i, now)).join('') || `<li class="bf2-empty">${S.starOnly ? '관심 표시한 공고가 없습니다.' : '이 조건으로 최근 게시된 모집 공고가 없습니다.'}</li>`;
  // 오늘의 최우선: 전체에서 최우선 등급 상위 3건(확인함 제외)
  const top = rankItems(d.items, { now, seen }).filter((x) => x.s.grade === 'top' && !done.has(keyOf(x))).slice(0, 3);
  $('#bfTop').innerHTML = top.length ? `<p class="bf2-cap">오늘 먼저 볼 공고</p><ol>${top.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><span>${esc(x.sourceName)} · ${when(x, now)}</span></li>`).join('')}</ol>` : '';
  const ok = d.sources.filter((s) => s.ok).length;
  $('#bfStatus').innerHTML = `<span class="dot ${ok === d.sources.length ? 'ok' : 'warn'}"></span>마지막 확인 ${KT.format(new Date(d.generatedAt))} · 게시판 ${d.sources.length}곳 중 ${ok}곳 정상 · 지난 방문 뒤 새 공고 <b>${freshKeys.size}</b>건`;
  $('#bfSrc').innerHTML = d.sources.map((s) => `<li class="${s.ok ? 'ok' : 'bad'}">${avatar(s.id)}<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a><span>${s.ok ? `모집 글 ${s.found}건` : `읽기 실패${s.error ? ` · ${esc(s.error)}` : ''}`}</span></li>`).join('');
  document.title = `${freshKeys.size ? `(${freshKeys.size}) ` : ''}데일리 브리핑 — 실시간 기회 추적 · 국정 상황판`;
}

async function load(force = false) {
  if (S.loading) return;
  S.loading = true; $('#bfRefresh').disabled = true;
  try {
    const r = await fetch(`/api/opportunities?days=30${force ? `&t=${Math.floor(Date.now() / 60000)}` : ''}`, { cache: force ? 'no-store' : 'no-cache' });
    if (!r.ok) throw new Error(`응답 ${r.status}`);
    const d = await r.json();
    const before = S.data ? new Set(S.data.items.map(keyOf)) : null;
    S.data = d; S.err = null;
    // 새 공고: 처음 방문이면 기준이 없으므로 표시하지 않는다. 이후엔 지난 방문 목록·이번 화면 목록과 비교
    const base = before || seen;
    if (base.size) for (const x of d.items) if (!base.has(keyOf(x)) && !seen.has(keyOf(x))) freshKeys.add(keyOf(x));
  } catch (e) { S.err = e.message; } finally { S.loading = false; $('#bfRefresh').disabled = false; }
  render();
}
// 떠날 때 지금 본 목록을 '본 것'으로 남긴다(다음 방문의 새 공고 기준)
addEventListener('pagehide', () => { if (S.data) store.set('bf2-seen', [...new Set([...seen, ...S.data.items.map(keyOf)])].slice(-600)); });

document.addEventListener('click', (e) => {
  const li = e.target.closest('.bf2-it'); if (!li) return;
  const k = li.dataset.k;
  if (e.target.closest('[data-star]')) { stars.has(k) ? stars.delete(k) : stars.add(k); store.set('bf2-star', [...stars]); render(); }
  if (e.target.closest('[data-done]')) { done.has(k) ? done.delete(k) : done.add(k); store.set('bf2-done', [...done]); render(); }
});
$('#bfStarOnly').addEventListener('change', (e) => { S.starOnly = e.target.checked; render(); });
$('#bfRefresh').addEventListener('click', () => load(true));
setInterval(() => { if (!document.hidden) load(); }, 10 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.data && Date.now() - Date.parse(S.data.generatedAt) > 15 * 60 * 1000) load(); });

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

render();
load();
