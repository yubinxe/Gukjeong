// 국정 상황판 · 공용 계층 (의존성 0) — 자동 갱신 상태 · 신규 기사 · 읽던 자리 지키기 · 반응형 추이 차트
// app.js 는 통합 스크립트가 꽂은 짧은 고리(window.__gk*)와 'gk:data' 사건으로만 이 파일과 만난다. 이 파일이 없으면 app.js 는 원래대로 돈다.
import { newArticles, snapshotOf, statusOf, multiLineSVG, seriesFromData, leadOf } from './lib.mjs?v=2';

const $ = (id) => document.getElementById(id);
const SEEN = 'gk-seen-v1';
const read = () => { try { return JSON.parse(localStorage.getItem(SEEN) || 'null'); } catch { return null; } };
const write = (v) => { try { localStorage.setItem(SEEN, JSON.stringify(v)); } catch { /* 저장 공간 부족·사생활 보호 모드 */ } };

/* ── 읽던 자리 지키기: 다시 그려도 보고 있던 항목이 화면의 같은 높이에 남는다 ── */
const KEYED = '[data-open],[data-rel],[id]';
function anchorNow() {
  if (scrollY < 40) return null;
  const top = (document.querySelector('header.bar')?.getBoundingClientRect().bottom || 0) + 8;
  for (const el of document.querySelectorAll(`main ${KEYED}`)) {
    const r = el.getBoundingClientRect();
    if (r.height && r.bottom > top && r.top >= top - 4 && r.top < innerHeight) {
      const sel = el.dataset.open ? `[data-open="${CSS.escape(el.dataset.open)}"]` : el.dataset.rel ? `[data-rel="${CSS.escape(el.dataset.rel)}"]` : `#${CSS.escape(el.id)}`;
      return { sel, top: r.top };
    }
  }
  return null;
}
function keep(fn) {
  const a = anchorNow(), y0 = scrollY, html = document.documentElement;
  const prev = html.style.overflowAnchor;
  html.style.overflowAnchor = 'none'; // 브라우저 자동 보정과 겹치지 않게
  try { fn(); } finally {
    if (a) {
      const el = document.querySelector(`main ${a.sel}`);
      if (el) { const d = el.getBoundingClientRect().top - a.top; if (Math.abs(d) > 1) scrollTo({ top: scrollY + d, behavior: 'instant' }); }
      else if (Math.abs(scrollY - y0) > 1) scrollTo({ top: y0, behavior: 'instant' });
    }
    html.style.overflowAnchor = prev;
  }
}

/* ── 상태 표시: '최종 수집 12:20 · 신규 8건 · 정상' ── */
let cur = null, fresh = null; // fresh: { gen, n } — 이 세대에서 실제로 센 신규 기사 수
function paint() {
  const st = statusOf(cur);
  const dot = $('gkSt'), nw = $('gkNew'), live = $('gkLive');
  if (dot) { dot.dataset.s = st.key; dot.title = `수집 상태: ${st.label}`; }
  if (nw) {
    const n = fresh && cur && fresh.gen === cur.generatedAt ? fresh.n : null;
    nw.hidden = n == null && st.key === 'ok';
    nw.textContent = [n != null ? (n ? `신규 ${n.toLocaleString('ko-KR')}건` : '신규 없음') : '', st.key === 'ok' ? '' : st.label].filter(Boolean).join(' · ');
    nw.dataset.s = st.key;
  }
  if (live) live.textContent = cur ? `수집 상태 ${st.label}` : '';
}
function onData({ d, prev }) {
  if (!d?.sections) return;
  cur = d;
  if (!d.stale) {
    const base = prev && !prev.stale ? snapshotOf(prev) : read();
    const n = newArticles(d, base);
    const saved = read();
    if (n != null) fresh = { gen: d.generatedAt, n };
    else if (saved?.gen === d.generatedAt && saved.fresh?.gen === d.generatedAt) fresh = saved.fresh; // 새로고침해도 같은 세대면 같은 수
    if (!saved || Date.parse(d.generatedAt) >= Date.parse(saved.gen)) write({ ...snapshotOf(d), fresh });
    if (n && prev && scrollY > 480) pill(n);
  }
  paint();
  lead(d);
}
addEventListener('gk:data', (e) => onData(e.detail || {}));
setInterval(() => { if (!document.hidden) paint(); }, 30 * 1000);

/* ── 메인 헤드라인: 청와대 배너 위 한 줄. 누르면 원문으로 ── */
const KST = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function lead(d) {
  const el = $('gkLead'); if (!el) return;
  const h = leadOf(d);
  if (!h) { el.dataset.empty = ''; el.innerHTML = '<p class="gl-k"><span class="gl-tag">메인 헤드라인</span></p><p class="gl-none">지금은 고를 만한 보도가 없습니다.</p>'; return; }
  delete el.dataset.empty;
  const at = Date.parse(h.lastAt || h.publishedAt);
  const meta = [
    escH(h.source),
    h.independent ? `<b>${h.independent}</b>개 매체` : '',
    h.recent3h ? `최근 3시간 <b>${h.recent3h}</b>건` : '',
    at ? `마지막 보도 ${KST.format(new Date(at))}` : '',
  ].filter(Boolean).join('<i aria-hidden="true">·</i>');
  el.innerHTML = `<p class="gl-k"><span class="gl-tag">메인 헤드라인</span><span>지금 가장 많이 다룬 보도${h.stage === '급증' ? ' · 보도 급증' : ''}</span></p>
    <a class="gl-t" href="${escH(h.link)}" target="_blank" rel="noopener noreferrer">${escH(h.title)}<span class="gl-go" aria-hidden="true">원문 ↗</span><span class="visually-hidden">(${escH(h.source)} 원문, 새 창)</span></a>
    <p class="gl-m">${meta}</p>`;
}

/* ── 새 기사 알림: 아래로 읽는 중이면 위로 끌어올리지 않고 작은 표지만 ── */
let pillEl, pillT;
function pill(n) {
  if (!pillEl) {
    pillEl = document.createElement('button');
    pillEl.type = 'button'; pillEl.className = 'gk-pill';
    pillEl.addEventListener('click', () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); hide(); });
    document.body.append(pillEl);
  }
  pillEl.textContent = `새 기사 ${n.toLocaleString('ko-KR')}건 · 맨 위로`;
  pillEl.dataset.on = '';
  clearTimeout(pillT); pillT = setTimeout(hide, 9000);
}
const hide = () => { if (pillEl) delete pillEl.dataset.on; };
addEventListener('scroll', () => { if (pillEl && scrollY < 200) hide(); }, { passive: true });

/* ── 부동산 추이 차트: 칸 폭에 맞춰 그린다 ── */
function mline(series, host) {
  const w = host?.clientWidth || 0;
  return w ? multiLineSVG(series, w) : null; // null → app.js 원래 그림
}
// 폭이 바뀌면 같은 자료로 다시 배치한다. svg 요소는 그대로 두고 속만 갈아 app.js 가 붙인 포인터 처리를 지킨다.
const ro = 'ResizeObserver' in window ? new ResizeObserver((ents) => {
  for (const ent of ents) {
    const host = ent.target, svg = host.querySelector('svg.gk-ml');
    if (!svg) continue;
    const w = Math.round(host.clientWidth);
    if (!w || Math.abs(w - Number(svg.dataset.cw)) < 8) continue;
    const t = document.createElement('div');
    t.innerHTML = multiLineSVG(seriesFromData(JSON.parse(svg.dataset.ml)), w);
    const nx = t.firstElementChild, oldMx = svg.querySelector('.mx');
    for (const k of ['viewBox', 'data-w', 'data-cw', 'style']) svg.setAttribute(k, nx.getAttribute(k));
    const kids = [...nx.childNodes];
    const newMx = nx.querySelector('.mx');
    if (oldMx && newMx) { for (const k of ['y1', 'y2']) oldMx.setAttribute(k, newMx.getAttribute(k)); kids[kids.indexOf(newMx)] = oldMx; }
    svg.replaceChildren(...kids);
  }
}) : null;
function watch() {
  const h = $('reTrend'); if (h && ro) ro.observe(h);
  // 월별 지도: 가로로 넘기는 좁은 화면이면 가장 최근 달이 보이게 오른쪽 끝에서 시작
  const heat = $('reHeat');
  if (heat) new MutationObserver(() => { if (heat.scrollWidth > heat.clientWidth + 4) heat.scrollLeft = heat.scrollWidth; }).observe(heat, { childList: true });
}

/* ── 학술 활용: 지금 보기와 수집 시각으로 인용 정보를 만든다(바닥글 '이 화면 인용하기') ── */
window.__citeMeta = () => {
  const tab = document.querySelector('nav.views [aria-selected="true"]')?.textContent?.trim() || '종합 상황판';
  const q = new URLSearchParams(location.search);
  const kw = q.get('q') || q.get('kw');
  // 종합 수집 자료(보도·거시)로 그리는 보기만 그 수집 시각을 자료 기준으로 쓴다. 해외·시장·부동산은 따로 받는 자료라 화면의 기준 표기를 그대로 옮긴다.
  const v = q.get('v') || 'home';
  const own = { global: null, street: 'stMeta', realty: 'reMeta' };
  const shown = cur?.stale ? '대체 자료' : '보도 수집 시각';
  if (v in own) {
    const label = own[v] && document.getElementById(own[v])?.textContent?.trim();
    return { title: tab, kind: 'webpage', url: location.href, note: label ? `실시간 화면 — 화면 표기 '${label}'` : '실시간 화면 — 열람 시점의 자료' };
  }
  return {
    title: tab, sub: kw ? `검색: ${kw}` : undefined, kind: 'webpage', url: location.href,
    issued: cur?.generatedAt, note: cur?.generatedAt ? `실시간 화면 — 자료 기준 시각은 ${shown}` : undefined,
  };
};

if (!window.__gkInit) {
  window.__gkInit = true;
  import('/cite/auto.js?v=1').catch(() => {}); // 인용 모듈이 없는 배포에서도 화면은 그대로
  if (document.getElementById('gfFlow')) import('/world/flow.js?v=1').catch(() => {}); // 해외 탭: 세계 보도 흐름
  window.__gkKeep = keep;
  window.__gkMultiLine = mline;
  watch();
  if (window.__gkLast) onData(window.__gkLast); // app.js 가 이 파일보다 먼저 그린 첫 자료
  paint();
}
