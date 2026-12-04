// 국정 상황판 · 브리핑 — 실시간 기회 추적 (의존성 0). 자료: /api/opportunities (서울 리전, CDN 20분)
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
      <p class="k"><span class="gr gr-${x.s.grade}">${GRADE[x.s.grade]}</span><span>${esc(x.sourceName)}</span><span>${when(x, now)}${x.date ? ` · ${x.date.slice(5).replace('-', '.')}` : ''}</span>${freshKeys.has(k) ? '<span class="nw">새 공고</span>' : ''}<span class="pt" title="핵심 ${x.s.parts.role} · 게시판 ${x.s.parts.group} · 최신 ${x.s.parts.fresh} · 처음 ${x.s.parts.isNew}">${x.s.total}점</span></p>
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
  const pool = d.items.filter((x) => (S.group === 'all' || x.group === S.group) && (ageDays(x.date, now) ?? 99) <= S.days && (!S.starOnly || stars.has(keyOf(x))));
  const ranked = rankItems(pool, { now, seen, sort: S.sort });
  $('#bfList').innerHTML = ranked.map((x, i) => row(x, i, now)).join('') || `<li class="bf2-empty">${S.starOnly ? '관심 표시한 공고가 없습니다.' : '이 조건으로 최근 게시된 모집 공고가 없습니다.'}</li>`;
  // 오늘의 최우선: 전체에서 최우선 등급 상위 3건(확인함 제외)
  const top = rankItems(d.items, { now, seen }).filter((x) => x.s.grade === 'top' && !done.has(keyOf(x))).slice(0, 3);
  $('#bfTop').innerHTML = top.length ? `<p class="bf2-cap">오늘 먼저 볼 공고</p><ol>${top.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><span>${esc(x.sourceName)} · ${when(x, now)}</span></li>`).join('')}</ol>` : '';
  const ok = d.sources.filter((s) => s.ok).length;
  $('#bfStatus').innerHTML = `<span class="dot ${ok === d.sources.length ? 'ok' : 'warn'}"></span>마지막 확인 ${KT.format(new Date(d.generatedAt))} · 게시판 ${d.sources.length}곳 중 ${ok}곳 정상 · 지난 방문 뒤 새 공고 <b>${freshKeys.size}</b>건`;
  $('#bfSrc').innerHTML = d.sources.map((s) => `<li class="${s.ok ? 'ok' : 'bad'}"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a><span>${s.ok ? `모집 글 ${s.found}건` : `읽기 실패${s.error ? ` · ${esc(s.error)}` : ''}`}</span></li>`).join('');
  document.title = `${freshKeys.size ? `(${freshKeys.size}) ` : ''}브리핑 — 실시간 기회 추적 · 국정 상황판`;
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
