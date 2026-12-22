// 국정 상황판 · 탐색 계층 3.1 (의존성 0) — 운영 app.js·모듈 페이지 어디서나 같은 탭 줄 동작
//   · 처음 열 때 지금 화면의 탭을 보이는 자리로(오른쪽 끝 '스타트업'·'출처 분석'도 바로 보인다)
//   · 넘침 표시(왼쪽 그늘 · 고정된 출처 분석 앞 그늘) · 마우스 화면에서는 넘기기 단추와 세로 휠 → 가로 이동
//   · 아래 탭 막대: 전체 메뉴의 '아래 탭 고르기'에서 다섯 칸까지 골라 바꾼다(이 기기에만 저장)
//   · 머리·탭 줄 높이를 --bar-h · --views-h 로 알려 sticky 요소가 겹치지 않게
import { NAV, TAB_MAX, DEFAULT_TABS, ITEMS, byId, cleanTabs, tabLink, absHref } from './tabs.mjs';

const views = document.querySelector('nav.views');
const row = views?.querySelector('.views-in');
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function edges() {
  if (!row) return;
  const max = row.scrollWidth - row.clientWidth;
  views.classList.toggle('vw-l', max > 2 && row.scrollLeft > 2);
  views.classList.toggle('vw-r', max > 2 && row.scrollLeft < max - 2);
}

function reveal(smooth) {
  const a = row?.querySelector('[aria-selected="true"]');
  if (!a || row.scrollWidth <= row.clientWidth) return;
  if (a.hasAttribute('data-pin')) { row.scrollTo({ left: row.scrollWidth, behavior: 'auto' }); return; }
  const pin = row.querySelector('[data-pin]')?.offsetWidth || 0;
  const l = a.offsetLeft, r = l + a.offsetWidth, vl = row.scrollLeft, vr = vl + row.clientWidth - pin;
  if (l >= vl + 8 && r <= vr - 8) return;
  const target = Math.max(0, l - (row.clientWidth - pin - a.offsetWidth) / 2);
  row.scrollTo({ left: target, behavior: smooth && !still() ? 'smooth' : 'auto' });
}

function arrows() {
  const mk = (cls, label, d) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `vw-arr ${cls}`; b.setAttribute('aria-label', label); b.tabIndex = -1;
    b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
    views.appendChild(b);
    return b;
  };
  const prev = mk('vw-prev', '앞 메뉴 보기', 'M10 3L5 8l5 5'), next = mk('vw-next', '뒤 메뉴 보기', 'M6 3l5 5-5 5');
  const step = () => Math.max(160, row.clientWidth * 0.6);
  prev.addEventListener('click', () => row.scrollBy({ left: -step(), behavior: still() ? 'auto' : 'smooth' }));
  next.addEventListener('click', () => row.scrollBy({ left: step(), behavior: still() ? 'auto' : 'smooth' }));
  // 단추 자리: 탭 줄 안쪽 경계(가운데 정렬된 1600px 칸) · 다음 단추는 고정된 출처 분석 바로 앞
  const place = () => {
    const vr = views.getBoundingClientRect(), rr = row.getBoundingClientRect();
    const pin = row.querySelector('[data-pin]')?.offsetWidth || 0;
    prev.style.left = `${Math.max(0, rr.left - vr.left)}px`;
    next.style.right = `${Math.max(0, vr.right - rr.right) + pin}px`;
  };
  new ResizeObserver(place).observe(row);
  place();
}

function heights() {
  const bar = document.querySelector('header.bar');
  const set = () => {
    const root = document.documentElement.style;
    if (bar) root.setProperty('--bar-h', `${bar.offsetHeight}px`);
    root.setProperty('--views-h', `${views && getComputedStyle(views).display !== 'none' ? views.offsetHeight : 0}px`);
  };
  const ro = new ResizeObserver(set);
  if (bar) ro.observe(bar);
  if (views) ro.observe(views);
  set();
}

if (row) {
  row.addEventListener('scroll', edges, { passive: true });
  new ResizeObserver(() => { edges(); }).observe(row);
  // 세로 휠을 가로 이동으로(마우스 휠뿐인 화면에서 넘친 메뉴에 닿게). 가로 스크롤이 이미 있는 입력(트랙패드)은 그대로
  row.addEventListener('wheel', (e) => {
    if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.ctrlKey) return;
    const max = row.scrollWidth - row.clientWidth;
    if ((e.deltaY < 0 && row.scrollLeft <= 0) || (e.deltaY > 0 && row.scrollLeft >= max)) return;
    e.preventDefault();
    row.scrollLeft += e.deltaY;
  }, { passive: false });
  // 운영 app.js 가 보기를 바꾸면(aria-selected) 그 탭을 보이는 자리로
  new MutationObserver(() => reveal(true)).observe(row, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
  arrows();
  reveal(false);
  edges();
  document.fonts?.ready.then(() => { reveal(false); edges(); });
}
heights();

/* ── 아래 탭 고르기 ── */
(function tabs() {
  const bar = document.querySelector('.tabbar'), sheet = document.querySelector('#moreSheet .sh-in'), more = bar?.querySelector('#moreBtn');
  if (!bar || !more) return;
  const KEY = 'gk-tabs', abs = !document.querySelector('.views [data-view]');   // 종합 화면만 app.js 가 data-view 로 보기를 바꾼다
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  let cur = cleanTabs(saved());
  // 지금 화면: 위쪽 탭 줄에서 고른 칸, 줄에 없는 화면은 주소로
  const here = () => {
    const a = document.querySelector('.views [aria-selected="true"]');
    return a ? ITEMS.find((x) => (a.dataset.view ? x.view === a.dataset.view : absHref(x) === a.getAttribute('href')))?.id : ITEMS.find((x) => !x.view && x.href === location.pathname)?.id;
  };
  const mark = () => {
    const id = here();
    bar.querySelectorAll('a').forEach((a, i) => (cur[i] === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    more.toggleAttribute('data-on', !cur.includes(id));
  };
  const draw = () => {
    bar.querySelectorAll('a').forEach((a) => a.remove());
    more.insertAdjacentHTML('beforebegin', cur.map((id) => tabLink(id, { abs })).join(''));
    bar.style.setProperty('--tab-n', cur.length + 1);
    mark();
  };
  if (cur.join() !== DEFAULT_TABS.join()) draw(); else mark();
  if (views) new MutationObserver(mark).observe(views, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
  if (!sheet) return;
  const box = document.createElement('details');
  box.className = 'tp';
  const paint = () => {
    box.innerHTML = `<summary>아래 탭 고르기<span>${cur.length}/${TAB_MAX}칸</span></summary><p>자주 보는 화면을 누른 순서대로 아래에 놓습니다. 빼도 전체 메뉴에는 그대로 있습니다.</p>
      <div class="tp-l">${NAV.flatMap((g) => g.items).map((x) => { const n = cur.indexOf(x.id); return `<button type="button" data-tp="${x.id}" aria-pressed="${n >= 0}">${x.label}<i>${n >= 0 ? n + 1 : ''}</i></button>`; }).join('')}</div>
      <button type="button" class="tp-r" data-tp-reset>기본값으로</button>`;
  };
  const save = (ids) => { cur = ids; try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* 저장 불가: 이번 화면에서만 */ } draw(); paint(); };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tp]');
    if (e.target.closest('[data-tp-reset]')) { save([...DEFAULT_TABS]); return; }
    if (!b || !byId(b.dataset.tp)) return;
    const id = b.dataset.tp, on = cur.includes(id), note = box.querySelector('p');
    if (on && cur.length === 1) { note.textContent = '한 칸은 남겨 두어야 합니다.'; return; }
    if (!on && cur.length >= TAB_MAX) { note.textContent = `${TAB_MAX}칸이 모두 찼습니다. 하나를 빼고 다시 눌러 주세요.`; return; }
    save(on ? cur.filter((x) => x !== id) : [...cur, id]);
    box.querySelector(`[data-tp="${id}"]`)?.focus({ preventScroll: true });
  });
  paint();
  sheet.querySelector('.sh-grp')?.before(box);
})();
